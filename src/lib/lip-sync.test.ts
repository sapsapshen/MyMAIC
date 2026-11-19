import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MOUTH_MAX_OPENNESS,
  MOUTH_SILENCE_SNAP_MS,
  clampOpenness,
  createMouthDriver,
  rmsToOpenness,
  stepOpenness,
  type MouthContextLike,
  type MouthAnalyserLike,
} from './lip-sync.ts';

const FRAME_MS = 1000 / 60;

function createFakeAudioContext(options: { resumeState?: string; throwOnSource?: boolean } = {}) {
  let state = 'suspended';
  const calls = { sources: 0, analysers: 0, resumed: 0, closed: 0, destinationConnections: 0 };
  const data = new Uint8Array(512).fill(128);
  const analyser: MouthAnalyserLike = {
    fftSize: 512,
    smoothingTimeConstant: 1,
    frequencyBinCount: 256,
    getByteTimeDomainData(target: Uint8Array<ArrayBuffer>) {
      target.set(data);
    },
    connect() {
      calls.destinationConnections += 1;
    },
    disconnect() {},
  };
  const context: MouthContextLike = {
    get state() {
      return state;
    },
    destination: {},
    createAnalyser() {
      calls.analysers += 1;
      return analyser;
    },
    createMediaElementSource() {
      if (options.throwOnSource) throw new Error('HTMLMediaElement already connected');
      calls.sources += 1;
      return { connect() {}, disconnect() {} };
    },
    async resume() {
      calls.resumed += 1;
      state = options.resumeState ?? 'running';
    },
    async close() {
      calls.closed += 1;
      state = 'closed';
    },
  };
  const setAmplitude = (amplitude: number) => {
    const value = Math.round(127 * amplitude);
    data.fill(128 + value);
  };
  return { context, analyser, calls, setAmplitude, stateNow: () => state };
}

describe('rmsToOpenness', () => {
  it('keeps silence at rest', () => {
    assert.equal(rmsToOpenness(0), 0);
    assert.equal(rmsToOpenness(0.0005), 0);
    assert.equal(rmsToOpenness(0.004), 0);
    assert.equal(rmsToOpenness(Number.NaN), 0);
  });

  it('maps normal speech into a visible but restrained range', () => {
    const quietSpeech = rmsToOpenness(0.03);
    const normalSpeech = rmsToOpenness(0.12);
    assert.ok(quietSpeech >= 0.2 && quietSpeech <= 0.8, `quiet speech was ${quietSpeech}`);
    assert.ok(normalSpeech >= 0.2 && normalSpeech <= 0.8, `normal speech was ${normalSpeech}`);
    assert.ok(normalSpeech > quietSpeech);
  });

  it('caps a shout below a fully open mouth', () => {
    const shout = rmsToOpenness(0.8);
    assert.ok(shout <= MOUTH_MAX_OPENNESS, `shout was ${shout}`);
    assert.equal(rmsToOpenness(1), MOUTH_MAX_OPENNESS);
  });

  it('grows monotonically with loudness', () => {
    let previous = -1;
    for (const rms of [0.002, 0.008, 0.02, 0.05, 0.1, 0.2, 0.35, 0.6]) {
      const level = rmsToOpenness(rms);
      assert.ok(level >= previous, `level dropped at rms=${rms}`);
      previous = level;
    }
  });
});

describe('stepOpenness', () => {
  it('opens faster than it closes', () => {
    const opening = stepOpenness(0.2, 0.8, FRAME_MS) - 0.2;
    const closing = 0.8 - stepOpenness(0.8, 0.2, FRAME_MS);
    assert.ok(opening > closing, `attack step ${opening} should exceed release step ${closing}`);
  });

  it('clamps and survives bad deltas', () => {
    assert.equal(clampOpenness(-3), 0);
    assert.equal(clampOpenness(7), 1);
    assert.ok(stepOpenness(0, 1, Number.NaN) > 0);
    assert.ok(stepOpenness(1, 1, 1000) <= 1);
  });
});

describe('createMouthDriver', () => {
  it('creates, resumes, attaches, samples and disposes the graph', async () => {
    const fake = createFakeAudioContext();
    let clock = 0;
    const driver = createMouthDriver({ createContext: () => fake.context, now: () => clock });

    assert.equal(driver.sample(clock), 0, 'no mouth movement before attach');

    const ready = await driver.prepare();
    assert.equal(ready, true);
    assert.equal(fake.calls.resumed, 1, 'AudioContext must be resumed before binding');

    const element = {};
    assert.equal(driver.attach(element), true);
    assert.equal(fake.calls.sources, 1);
    assert.equal(fake.calls.destinationConnections, 1);

    // Loud "speech" over ~200 ms opens the mouth, capped by the restrained max.
    fake.setAmplitude(0.6);
    let level = 0;
    for (let i = 0; i < 12; i += 1) {
      clock += FRAME_MS;
      level = driver.sample(clock);
    }
    assert.ok(level > 0.5, `mouth stayed at ${level} while audio was loud`);
    assert.ok(level <= MOUTH_MAX_OPENNESS);

    // Silence must shut it within the 150 ms budget.
    fake.setAmplitude(0);
    const silentStart = clock;
    for (let i = 0; i < 30; i += 1) {
      clock += FRAME_MS;
      level = driver.sample(clock);
      if (level === 0) break;
    }
    assert.equal(level, 0, 'mouth must close on silence');
    assert.ok(clock - silentStart <= 150, `closing took ${clock - silentStart} ms`);
    assert.ok(MOUTH_SILENCE_SNAP_MS <= 150);

    driver.stop();
    assert.equal(driver.level, 0);
    assert.equal(fake.calls.closed, 1, 'the AudioContext must be closed when speech stops');
    assert.equal(fake.stateNow(), 'closed');
  });

  it('does not animate when the context cannot run', async () => {
    const fake = createFakeAudioContext({ resumeState: 'suspended' });
    const driver = createMouthDriver({ createContext: () => fake.context });
    assert.equal(await driver.prepare(), false);
    assert.equal(driver.attach({}), false, 'no analyser without a running context');
    assert.equal(fake.calls.sources, 0);
    driver.stop();
    assert.equal(fake.calls.closed, 1);
  });

  it('keeps playback intact when the element is already bound', async () => {
    const fake = createFakeAudioContext({ throwOnSource: true });
    const driver = createMouthDriver({ createContext: () => fake.context });
    assert.equal(await driver.prepare(), true);
    assert.equal(driver.attach({}), false, 'attach must fail soft');
    assert.equal(driver.sample(16), 0);
    driver.dispose();
    assert.equal(fake.calls.closed, 1);
  });

  it('binds one element at a time and stops cleanly between utterances', async () => {
    const fake = createFakeAudioContext();
    let clock = 0;
    const driver = createMouthDriver({ createContext: () => fake.context, now: () => clock });
    await driver.prepare();

    const first = { id: 1 };
    assert.equal(driver.attach(first), true);
    assert.equal(driver.attach(first), true, 're-attaching the same element is a no-op');
    assert.equal(fake.calls.sources, 1);

    fake.setAmplitude(0.45);
    for (let i = 0; i < 10; i += 1) {
      clock += FRAME_MS;
      driver.sample(clock);
    }
    assert.ok(driver.level > 0.3);

    driver.stop();
    assert.equal(driver.level, 0);

    // Second utterance creates a fresh graph instead of reusing a closed one.
    const second = { id: 2 };
    const readyAgain = await driver.prepare();
    assert.equal(readyAgain, true);
    assert.equal(driver.attach(second), true);
    assert.equal(fake.calls.sources, 2);
    driver.stop();
    assert.equal(fake.calls.closed, 2);
  });
});
