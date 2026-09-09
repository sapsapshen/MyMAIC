import { readFile } from 'node:fs/promises';
import { clampOpenness, smoothOpennessSeries, type LipSyncManifest, type LipSyncSegment } from '@/lib/lip-sync';

interface WavPcmData {
  sampleRate: number;
  samples: Int16Array;
}

function readAscii(buffer: Buffer, offset: number, length: number): string {
  return buffer.toString('ascii', offset, offset + length);
}

function parseWavPcm(buffer: Buffer): WavPcmData {
  if (buffer.length < 44 || readAscii(buffer, 0, 4) !== 'RIFF' || readAscii(buffer, 8, 4) !== 'WAVE') {
    throw new Error('Unsupported WAV file: missing RIFF/WAVE header.');
  }

  let offset = 12;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let channels = 0;
  let dataOffset = -1;
  let dataSize = 0;

  while (offset + 8 <= buffer.length) {
    const chunkId = readAscii(buffer, offset, 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const chunkStart = offset + 8;

    if (chunkId === 'fmt ') {
      channels = buffer.readUInt16LE(chunkStart + 2);
      sampleRate = buffer.readUInt32LE(chunkStart + 4);
      bitsPerSample = buffer.readUInt16LE(chunkStart + 14);
    } else if (chunkId === 'data') {
      dataOffset = chunkStart;
      dataSize = chunkSize;
      break;
    }

    offset = chunkStart + chunkSize + (chunkSize % 2);
  }

  if (dataOffset < 0 || sampleRate <= 0 || bitsPerSample !== 16 || channels < 1) {
    throw new Error('Unsupported WAV file: expected 16-bit PCM mono/stereo audio.');
  }

  const frameCount = Math.floor(dataSize / (bitsPerSample / 8) / channels);
  const samples = new Int16Array(frameCount);
  for (let index = 0; index < frameCount; index += 1) {
    const base = dataOffset + index * channels * 2;
    if (channels === 1) {
      samples[index] = buffer.readInt16LE(base);
      continue;
    }

    let mixed = 0;
    for (let channel = 0; channel < channels; channel += 1) {
      mixed += buffer.readInt16LE(base + channel * 2);
    }
    samples[index] = Math.round(mixed / channels);
  }

  return { sampleRate, samples };
}

function computeRms(samples: Int16Array, start: number, end: number): number {
  if (end <= start) return 0;
  let sumSquares = 0;
  for (let index = start; index < end; index += 1) {
    const normalized = samples[index] / 32768;
    sumSquares += normalized * normalized;
  }
  return Math.sqrt(sumSquares / (end - start));
}

export async function analyzeWavLipSyncFrames(
  wavPath: string,
  fps: number,
  durationSec?: number,
): Promise<number[]> {
  const buffer = await readFile(wavPath);
  const { sampleRate, samples } = parseWavPcm(buffer);
  const totalDurationSec = durationSec && durationSec > 0
    ? durationSec
    : samples.length / sampleRate;
  const frameCount = Math.max(1, Math.ceil(totalDurationSec * fps));
  const samplesPerFrame = Math.max(1, Math.floor(sampleRate / fps));

  const raw: number[] = [];
  let peakRms = 0.0001;
  for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
    const start = Math.min(samples.length, frameIndex * samplesPerFrame);
    const end = Math.min(samples.length, start + samplesPerFrame);
    const rms = computeRms(samples, start, end);
    raw.push(rms);
    if (rms > peakRms) peakRms = rms;
  }

  // Adaptive speech mapping: normalize against this clip's peak so mouth
  // opening tracks actual narration amplitude instead of a fixed threshold.
  const speechFloor = Math.max(0.008, peakRms * 0.08);
  const speechCeiling = Math.max(speechFloor + 0.02, peakRms * 0.92);
  const mapped = raw.map((rms) =>
    clampOpenness((rms - speechFloor) / (speechCeiling - speechFloor)),
  );

  return smoothOpennessSeries(mapped, 1);
}

export async function buildLipSyncManifest(args: {
  fps: number;
  segments: Array<{
    slideIndex: number;
    startSec: number;
    audioDurationSec: number;
    wavPath: string;
  }>;
}): Promise<LipSyncManifest> {
  const segments: LipSyncSegment[] = [];

  for (const segment of args.segments) {
    const frames = await analyzeWavLipSyncFrames(
      segment.wavPath,
      args.fps,
      segment.audioDurationSec,
    );
    segments.push({
      slideIndex: segment.slideIndex,
      startSec: segment.startSec,
      durationSec: segment.audioDurationSec,
      frames,
    });
  }

  return {
    version: 1,
    fps: args.fps,
    segments,
  };
}

