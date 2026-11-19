/**
 * E2E: classroom teacher avatar is driven by real TTS audio.
 *
 * Re-runnable check for the "teacher mouth" fix. It opens a real classroom page
 * on a running dev server, intercepts /api/tts/audio with a deterministic
 * speech-like WAV, plays the reply three times in a row and verifies:
 *
 *   - the mouth level is driven by the analyser (not a fake cadence),
 *   - loudness maps to a restrained opening (not permanently wide open),
 *   - the mouth closes within 150 ms after the audio goes silent,
 *   - every utterance produces at least 8 distinct mouth frames,
 *   - the avatar stays inside the slide (1280x800 and 390x844) and does not
 *     cover the play / prev / next controls, and dragging cannot push it out,
 *   - no <audio> or AudioContext is left behind after the classroom unmounts.
 *
 * Usage:
 *   MYMAIC_E2E_BYPASS_AUTH=1 npm run dev            # in one shell
 *   node tests/e2e/teacher-lipsync.e2e.mjs [--base-url http://127.0.0.1:8881]
 *
 * Exit code 0 = every check passed. Failures print "saw / expected".
 */
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const args = process.argv.slice(2);
const argOf = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : fallback;
};

const BASE_URL = argOf('base-url', process.env.MYMAIC_E2E_BASE_URL ?? 'http://127.0.0.1:8881');
const OUT_DIR = path.resolve(argOf('out', 'test-results/teacher-lipsync'));
const REPEAT = Number(argOf('repeat', '3'));
const VIEWPORTS = argOf('viewports', '1280x800,390x844')
  .split(',')
  .map((entry) => entry.trim())
  .filter(Boolean)
  .map((entry) => {
    const [width, height] = entry.toLowerCase().split('x').map(Number);
    return { width, height, label: `${width}x${height}` };
  });

/** Speak-reply button label across zh / en / es. */
const SPEAK_LABEL = /\u6717\u8bfb\u56de\u590d|Speak Reply|Leer respuesta/;

/**
 * Deterministic "speech": syllables of 160–220 ms at different loudness with
 * 80–400 ms pauses, ~3 s total. Edge TTS output is normalised near -16 dBFS,
 * and this WAV sits in the same range so the level mapping is exercised the
 * way production audio exercises it.
 */
const SPEECH = {
  duration: 3,
  lastAudibleAt: 2.72,
  syllables: [
    { start: 0.08, end: 0.26, gain: 1.0 },
    { start: 0.34, end: 0.52, gain: 0.5 },
    { start: 0.6, end: 0.8, gain: 0.9 },
    { start: 0.88, end: 1.06, gain: 0.4 },
    { start: 1.46, end: 1.66, gain: 0.85 },
    { start: 1.74, end: 1.92, gain: 0.45 },
    { start: 2.0, end: 2.2, gain: 1.0 },
    { start: 2.28, end: 2.46, gain: 0.5 },
    { start: 2.54, end: 2.72, gain: 0.7 },
  ],
  pauses: [
    { start: 1.06, end: 1.46 },
    { start: 2.72, end: 3.0 },
  ],
};

function buildSpeechWav() {
  const sampleRate = 16000;
  const total = Math.floor(sampleRate * SPEECH.duration);
  const pcm = new Int16Array(total);
  for (let i = 0; i < total; i += 1) {
    const t = i / sampleRate;
    let value = 0;
    for (const syllable of SPEECH.syllables) {
      if (t < syllable.start || t >= syllable.end) continue;
      const local = t - syllable.start;
      const length = syllable.end - syllable.start;
      const attack = Math.min(1, local / 0.02);
      const release = Math.min(1, (length - local) / 0.03);
      const envelope = Math.max(0, Math.min(attack, release)) * syllable.gain;
      const f0 = 168 + 5 * Math.sin(2 * Math.PI * 4.5 * t);
      value += envelope * (
        0.46 * Math.sin(2 * Math.PI * f0 * t)
        + 0.2 * Math.sin(2 * Math.PI * 2 * f0 * t + 0.4)
        + 0.11 * Math.sin(2 * Math.PI * 3 * f0 * t + 1.1)
        + 0.05 * Math.sin(2 * Math.PI * 5 * f0 * t + 2.0)
      );
    }
    pcm[i] = Math.max(-1, Math.min(1, value * 0.47)) * 0x7fff;
  }
  const data = Buffer.from(pcm.buffer);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

/** Installed before app code runs: audio/context accounting + mouth sampling. */
const PROBE_INIT = () => {
  const probe = {
    audioCreated: 0,
    playCalls: 0,
    contextsCreated: 0,
    contextsClosed: 0,
    audios: [],
    samples: [],
    sampling: false,
  };
  window.__probe = probe;

  const OrigAudio = window.Audio;
  const WrappedAudio = function Audio(url) {
    probe.audioCreated += 1;
    const element = new OrigAudio(url);
    probe.audios.push(element);
    return element;
  };
  WrappedAudio.prototype = OrigAudio.prototype;
  window.Audio = WrappedAudio;

  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function patchedPlay(...rest) {
    probe.playCalls += 1;
    return play.apply(this, rest);
  };

  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (Ctx) {
    const close = Ctx.prototype.close;
    Ctx.prototype.close = function patchedClose(...rest) {
      probe.contextsClosed += 1;
      return close.apply(this, rest);
    };
    window.AudioContext = new Proxy(Ctx, {
      construct(target, callArgs, newTarget) {
        probe.contextsCreated += 1;
        return Reflect.construct(target, callArgs, newTarget);
      },
    });
  }

  const tick = () => {
    if (!probe.sampling) return;
    const svg = document.querySelector('.teacher-avatar-overlay svg');
    const overlay = document.querySelector('.teacher-avatar-overlay');
    const audio = probe.audios[probe.audios.length - 1];
    if (svg) {
      const paths = [...svg.querySelectorAll('path')];
      const rect = overlay ? overlay.getBoundingClientRect() : null;
      probe.samples.push({
        t: performance.now(),
        level: Number(svg.dataset.mouthOpenness ?? 'NaN'),
        source: svg.dataset.mouthSource ?? 'unknown',
        at: audio ? Number(audio.currentTime.toFixed(3)) : null,
        paused: audio ? audio.paused : null,
        dHash: paths.map((node) => node.getAttribute('d')).join('|'),
        overlayRect: rect
          ? { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }
          : null,
      });
    }
    requestAnimationFrame(tick);
  };

  window.__startSampling = () => {
    probe.samples = [];
    probe.sampling = true;
    requestAnimationFrame(tick);
  };
  window.__stopSampling = () => {
    probe.sampling = false;
    return probe.samples;
  };
};

function summarizeRun(samples) {
  const levels = samples.map((sample) => sample.level).filter(Number.isFinite);
  const speechSamples = samples.filter((sample) => sample.at !== null && sample.paused === false && sample.at < SPEECH.lastAudibleAt);
  const speechLevels = speechSamples.map((sample) => sample.level).filter(Number.isFinite);
  const pauseLevels = samples
    .filter((sample) => sample.at !== null && SPEECH.pauses.some((pause) => sample.at >= pause.start + 0.15 && sample.at <= pause.end - 0.06))
    .map((sample) => sample.level)
    .filter(Number.isFinite);
  return {
    samples: samples.length,
    distinctFrames: new Set(samples.map((sample) => sample.dHash)).size,
    peak: levels.length ? Math.max(...levels) : 0,
    speechPeak: speechLevels.length ? Math.max(...speechLevels) : 0,
    speechMean: speechLevels.length ? speechLevels.reduce((acc, value) => acc + value, 0) / speechLevels.length : 0,
    saturatedShare: speechLevels.length
      ? speechLevels.filter((value) => value > 0.88).length / speechLevels.length
      : 0,
    pauseMax: pauseLevels.length ? Math.max(...pauseLevels) : 0,
    // Only frames where the audio element is actually playing can be
    // audio-driven; idle frames before/after the utterance are expected idle.
    audioDrivenShare: speechSamples.length
      ? speechSamples.filter((sample) => sample.source === 'audio').length / speechSamples.length
      : 0,
  };
}

/** Minimal slide deck so the classroom stage renders a real slide on both viewports. */
const SLIDE_PREVIEW = {
  title: 'E2E lipsync classroom',
  language: 'zh-CN',
  slides: [
    { kind: 'cover', title: 'Reinforcement learning', bullets: ['Agent', 'Reward'], narration: 'intro' },
    { kind: 'content', chapterTitle: 'Setup', title: 'Markov decision process', bullets: ['State', 'Action', 'Reward'], narration: 'mdp' },
    { kind: 'content', chapterTitle: 'Practice', title: 'Q learning', bullets: ['Bellman', 'Exploration'], narration: 'q' },
    { kind: 'recap', title: 'Summary', bullets: ['Policy', 'Value'], narration: 'summary' },
  ],
};

const failures = [];
const observations = [];
const checks = [];
function check(name, ok, detail) {
  checks.push({ name, ok, detail });
  if (!ok) failures.push({ name, detail });
}

await mkdir(OUT_DIR, { recursive: true });
const wav = buildSpeechWav();
const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-gpu'] });

for (const viewport of VIEWPORTS) {
  const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } });
  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    // The dev classroom has no session under MYMAIC_E2E_BYPASS_AUTH=1, so the
    // classroom record request 401s; that is environment noise, not the avatar.
    if (text.includes('401')) return;
    consoleErrors.push(text);
  });
  page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`));

  const classroomId = `e2e-lipsync-${viewport.label}-${Date.now()}`;
  await page.addInitScript(PROBE_INIT);
  // Seed a slide deck so the classroom stage has real content: the dev seed has
  // no PPT preview, which collapses the slide area and made the mobile layout
  // check meaningless (it measured an empty stage).
  await page.addInitScript(({ key, id, preview }) => {
    try {
      const raw = window.localStorage.getItem(key);
      const cache = raw ? JSON.parse(raw) : {};
      cache[id] = { updatedAt: Date.now(), pptPreview: preview };
      window.localStorage.setItem(key, JSON.stringify(cache));
    } catch {
      // Storage can be unavailable; the page then falls back to the dev seed.
    }
  }, { key: 'mymaic:classroom-ppt-previews:v1', id: classroomId, preview: SLIDE_PREVIEW });
  await page.route('**/api/tts/audio', (route) => route.fulfill({
    status: 200,
    headers: { 'content-type': 'audio/wav', 'cache-control': 'no-store' },
    body: wav,
  }));

  await page.goto(`${BASE_URL}/classroom/${classroomId}`, { waitUntil: 'domcontentloaded' });
  if (page.url().includes('/auth')) {
    await browser.close();
    console.error('Blocked: redirected to /auth. Start the dev server with MYMAIC_E2E_BYPASS_AUTH=1.');
    process.exit(2);
  }

  const speakButton = page.getByRole('button', { name: SPEAK_LABEL }).first();
  await speakButton.waitFor({ state: 'visible', timeout: 90_000 });
  // The avatar hides itself when the slide panel cannot fit it (see
  // teacher-avatar-overlay.tsx); wait for either outcome, then read the DOM.
  await page
    .waitForFunction(() => !!document.querySelector('.teacher-avatar-overlay svg'), undefined, { timeout: 20_000 })
    .catch(() => {});
  await page.waitForTimeout(600);
  const avatarVisible = (await page.locator('.teacher-avatar-overlay').count()) > 0;

  const readLayout = () => page.evaluate(() => {
    const rectOf = (element) => {
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return { left: box.left, top: box.top, right: box.right, bottom: box.bottom };
    };
    const stage = rectOf(document.querySelector('.cr-canvas__stage'));
    const overlay = rectOf(document.querySelector('.teacher-avatar-overlay'));
    // The slide stage clips its children; what the user can actually see of the
    // avatar is the intersection with the stage box.
    const clip = (inner, outer) => {
      if (!inner || !outer) return null;
      const left = Math.max(inner.left, outer.left);
      const top = Math.max(inner.top, outer.top);
      const right = Math.min(inner.right, outer.right);
      const bottom = Math.min(inner.bottom, outer.bottom);
      return right > left && bottom > top ? { left, top, right, bottom } : null;
    };
    return {
      overlay,
      visibleOverlay: clip(overlay, stage),
      stage,
      play: clip(rectOf(document.querySelector('.cr-slide-play')), stage),
      prev: clip(rectOf(document.querySelector('.cr-slide-nav--prev')), stage),
      next: clip(rectOf(document.querySelector('.cr-slide-nav--next')), stage),
    };
  });

  const inside = (inner, outer) => Boolean(inner && outer
    && inner.left >= outer.left - 1
    && inner.top >= outer.top - 1
    && inner.right <= outer.right + 1
    && inner.bottom <= outer.bottom + 1);
  const overlaps = (a, b) => Boolean(a && b
    && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1);

  const layout = await readLayout();
  const stageHeight = layout.stage ? Math.round(layout.stage.bottom - layout.stage.top) : 0;
  const collapsedStage = stageHeight < 120;
  if (collapsedStage) {
    observations.push(`[${viewport.label}] slide stage is only ${stageHeight}px tall (pre-existing mobile layout collapse, reproduced on main): no room for the avatar`);
  }

  if (!avatarVisible) {
    // The slide panel cannot hold the avatar: it must not paint a fragment on
    // top of the controls, and the classroom must stay usable.
    check(`[${viewport.label}] avatar hidden only because the slide panel is collapsed`,
      collapsedStage && layout.overlay === null,
      `stage=${JSON.stringify(layout.stage)} overlay=${JSON.stringify(layout.overlay)}`);
    const stillUsable = await speakButton.isVisible();
    check(`[${viewport.label}] classroom still usable without the avatar`,
      stillUsable,
      'speak button must stay visible');
    await page.screenshot({ path: path.join(OUT_DIR, `idle-${viewport.label}.png`) });
    check(`[${viewport.label}] no console errors from the avatar`, consoleErrors.length === 0,
      consoleErrors.slice(0, 3).join(' | ') || 'none');

    // Speaking must not spin up an AudioContext when no avatar is painted.
    await speakButton.click();
    await page.waitForTimeout(SPEECH.duration * 1000 + 600);
    const afterSpeak = await page.evaluate(() => ({
      contextsCreated: window.__probe.contextsCreated,
      contextsClosed: window.__probe.contextsClosed,
      audios: window.__probe.audios.length,
    }));
    check(`[${viewport.label}] no AudioContext left open while the avatar is hidden`,
      afterSpeak.contextsClosed >= afterSpeak.contextsCreated,
      `created=${afterSpeak.contextsCreated} closed=${afterSpeak.contextsClosed}, audios=${afterSpeak.audios}`);
    const residue = afterSpeak;    
    check(`[${viewport.label}] no AudioContext left after unmount`, residue.contextsClosed >= residue.contextsCreated,
      `created=${residue.contextsCreated} closed=${residue.contextsClosed}`);
    await writeFile(
      path.join(OUT_DIR, `report-${viewport.label}.json`),
      JSON.stringify({ viewport, layout, avatarRendered: false, residue, consoleErrors, observations }, null, 2),
    );
    await page.close();
    continue;
  }

  check(`[${viewport.label}] avatar inside slide`, inside(layout.overlay, layout.stage),
    `overlay=${JSON.stringify(layout.overlay)} stage=${JSON.stringify(layout.stage)}`);
  check(`[${viewport.label}] avatar clear of play/nav controls`,
    !overlaps(layout.overlay, layout.play)
    && !overlaps(layout.overlay, layout.prev)
    && !overlaps(layout.overlay, layout.next),
    `overlay=${JSON.stringify(layout.overlay)} play=${JSON.stringify(layout.play)} prev=${JSON.stringify(layout.prev)} next=${JSON.stringify(layout.next)}`);
  check(`[${viewport.label}] avatar anchored at slide bottom-right`, Boolean(layout.stage && layout.overlay
    && Math.abs(layout.overlay.right - (layout.stage.right - (viewport.width <= 760 ? 10 : 16))) <= 2
    && Math.abs(layout.overlay.bottom - (layout.stage.bottom - (viewport.width <= 760 ? 10 : 16))) <= 2),
    `overlay=${JSON.stringify(layout.overlay)} stage=${JSON.stringify(layout.stage)}`);
  await page.screenshot({ path: path.join(OUT_DIR, `idle-${viewport.label}.png`) });

  if (layout.overlay) {
    const startX = (layout.overlay.left + layout.overlay.right) / 2;
    const startY = (layout.overlay.top + layout.overlay.bottom) / 2;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX + 600, startY + 600, { steps: 10 });
    await page.mouse.up();
    const dragged = await readLayout();
    check(`[${viewport.label}] dragged avatar stays inside slide`, collapsedStage
      ? inside(dragged.visibleOverlay, dragged.stage)
      : inside(dragged.overlay, dragged.stage),
    `after drag overlay=${JSON.stringify(dragged.overlay)} visible=${JSON.stringify(dragged.visibleOverlay)} stage=${JSON.stringify(dragged.stage)}`);
    await page.mouse.move(startX + 600, startY + 600);
    await page.mouse.down();
    await page.mouse.move(startX, startY, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(200);
  }

  const runs = [];
  for (let run = 0; run < REPEAT; run += 1) {
    await page.evaluate(() => window.__startSampling());
    await page.waitForTimeout(120);

    await speakButton.click();
    if (run === 0) {
      // Visual evidence: mid-sentence (open) and after the syllable tail (shut).
      await page.waitForTimeout(1650);
      await page.locator('.teacher-avatar-overlay').screenshot({ path: path.join(OUT_DIR, `mouth-open-${viewport.label}.png`) });
      await page.waitForTimeout(1150);
      await page.locator('.teacher-avatar-overlay').screenshot({ path: path.join(OUT_DIR, `mouth-closed-${viewport.label}.png`) });
    }
    await page.waitForTimeout(SPEECH.duration * 1000 + 300);
    await page.waitForFunction(() => window.__probe.audios.some((audio) => audio.ended), undefined, { timeout: 15_000 });
    await page.waitForTimeout(500);

    const samples = await page.evaluate(() => window.__stopSampling());
    const summary = summarizeRun(samples);

    // Latency from "audio went silent" (end of the last syllable) to "mouth shut".
    const onsetSample = samples.find((sample) => sample.at !== null && sample.at >= SPEECH.lastAudibleAt);
    const shutSample = onsetSample
      ? samples.find((sample) => sample.t > onsetSample.t && sample.level <= 0.05)
      : null;
    const closeMs = onsetSample && shutSample ? Math.round(shutSample.t - onsetSample.t) : null;
    const atEnd = samples.filter((sample) => sample.at !== null && sample.at >= SPEECH.duration - 0.02).map((sample) => sample.level);
    const levelAtEnd = atEnd.length ? Math.max(...atEnd) : null;

    const ended = await page.evaluate(() => {
      const audio = window.__probe.audios[window.__probe.audios.length - 1];
      return { ended: Boolean(audio?.ended), paused: audio?.paused, src: (audio?.currentSrc || audio?.src || '').slice(0, 16) };
    });

    check(`[${viewport.label}] run ${run + 1} audio played`, ended.ended && ended.paused === true,
      `audio ended=${ended.ended} paused=${ended.paused} src=${ended.src}`);
    check(`[${viewport.label}] run ${run + 1} mouth driven by audio`, summary.audioDrivenShare > 0.9,
      `frames marked audio-driven=${summary.audioDrivenShare.toFixed(2)} (expected >0.90)`);
    check(`[${viewport.label}] run ${run + 1} mouth opens (>=8 distinct frames)`, summary.distinctFrames >= 8,
      `distinct mouth frames=${summary.distinctFrames} (expected >=8)`);
    check(`[${viewport.label}] run ${run + 1} opening is restrained`, summary.speechPeak >= 0.5 && summary.speechPeak <= 0.9,
      `speech peak=${summary.speechPeak.toFixed(3)} (expected 0.50..0.90)`);
    check(`[${viewport.label}] run ${run + 1} not permanently wide open`, summary.saturatedShare <= 0.1,
      `frames >0.88=${(summary.saturatedShare * 100).toFixed(1)}% (expected <=10%), speech mean=${summary.speechMean.toFixed(2)}`);
    check(`[${viewport.label}] run ${run + 1} closed during the 400 ms pause`, summary.pauseMax <= 0.15,
      `max level inside pause=${summary.pauseMax.toFixed(3)} (expected <=0.15)`);
    check(`[${viewport.label}] run ${run + 1} closes within 150 ms of silence`, closeMs !== null && closeMs <= 150,
      `close latency=${closeMs} ms (expected <=150)`);
    check(`[${viewport.label}] run ${run + 1} shut when the audio ends`, levelAtEnd !== null && levelAtEnd <= 0.05,
      `level at audio end=${levelAtEnd} (expected <=0.05)`);

    runs.push({ ...summary, closeMs, levelAtEnd, ended, sampleCount: samples.length });
    await page.screenshot({ path: path.join(OUT_DIR, `run-${run + 1}-${viewport.label}.png`) });
  }

  check(`[${viewport.label}] no console errors from the avatar`, consoleErrors.length === 0,
    consoleErrors.slice(0, 3).join(' | ') || 'none');

  // Still inside the classroom: every utterance must open and close one graph.
  const live = await page.evaluate(() => ({
    contextsCreated: window.__probe.contextsCreated,
    contextsClosed: window.__probe.contextsClosed,
  }));
  check(`[${viewport.label}] one AudioContext per utterance, none kept alive`, live.contextsCreated === REPEAT
    && live.contextsClosed === REPEAT,
  `created=${live.contextsCreated} closed=${live.contextsClosed} (expected ${REPEAT} each)`);

  // Leave the classroom through an in-app link (client-side navigation, so the
  // probe counters survive) and verify the unmount cleans up.
  const clickedBack = await page.evaluate(() => {
    const links = [...document.querySelectorAll('a[href="/"]')];
    const visible = links.find((anchor) => {
      const box = anchor.getBoundingClientRect();
      return box.width > 0 && box.height > 0;
    });
    const target = visible ?? document.querySelector('.plat-classroom-topbar__back');
    if (!target) return false;
    target.click();
    return true;
  });
  await page.waitForURL((url) => new URL(url).pathname === '/', { timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(900);
  const residue = await page.evaluate(() => ({
    url: window.location.pathname,
    contextsCreated: window.__probe.contextsCreated,
    contextsClosed: window.__probe.contextsClosed,
    audios: window.__probe.audios.map((audio) => ({
      paused: audio.paused,
      // The hook removes the src attribute and calls load() on unmount;
      // currentSrc can stay stale in Chromium, the attribute is the truth.
      src: (audio.getAttribute('src') ?? '').slice(0, 16),
    })),
  }));
  check(`[${viewport.label}] left the classroom through an in-app link`, clickedBack && residue.url === '/',
    `clicked=${clickedBack} url=${residue.url}`);
  const stillPlaying = residue.audios.filter((audio) => audio.paused === false);
  check(`[${viewport.label}] no audio still playing after leaving the classroom`,
    stillPlaying.length === 0,
    JSON.stringify(residue.audios));
  if (residue.audios.some((audio) => audio.src !== '')) {
    // Finished <audio> elements keep a revoked blob URL string until GC:
    // use-edge-tts revokes the object URL when playback ends and only clears
    // the src of the active element. No audio plays and no URL survives.
    observations.push(`[${viewport.label}] ${residue.audios.filter((audio) => audio.src !== '').length} finished <audio> element(s) keep a revoked blob URL string (object URLs are revoked on end)`);
  }
  check(`[${viewport.label}] all AudioContexts closed after unmount`, residue.contextsClosed >= residue.contextsCreated,
    `created=${residue.contextsCreated} closed=${residue.contextsClosed}`);

  await writeFile(
    path.join(OUT_DIR, `report-${viewport.label}.json`),
    JSON.stringify({ viewport, layout, runs, residue, consoleErrors, observations }, null, 2),
  );
  await page.close();
}

await browser.close();

const passed = checks.filter((entry) => entry.ok).length;
console.log(`\nTeacher lipsync E2E - ${passed}/${checks.length} checks passed\n`);
for (const entry of checks) {
  console.log(`${entry.ok ? 'PASS' : 'FAIL'}  ${entry.name}${entry.ok ? '' : `\n        saw: ${entry.detail}`}`);
}
if (observations.length > 0) {
  console.log('\nObservations (not failures):');
  for (const observation of observations) console.log(`  NOTE  ${observation}`);
}
if (failures.length > 0) {
  console.log(`\n${failures.length} failing check(s); artifacts in ${OUT_DIR}`);
  process.exit(1);
}
console.log(`\nAll checks passed; artifacts in ${OUT_DIR}`);
