/**
 * PPT 课堂视频回归：确保页面图片真正进入 Remotion 帧，运动参数在安全范围，
 * 且原有 TTS/时长/lipSync 计算没有被改动。
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  MAX_KEN_BURNS_SCALE,
  getActiveBulletIndex,
  getCrossfadeOpacity,
  getKenBurnsParams,
} from '@/components/remotion-composition/src/motion';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

function read(relativePath: string) {
  return readFileSync(`${ROOT}${relativePath}`, 'utf-8');
}

const localPptVideo = read('src/lib/server/local-ppt-video.ts');
const remotionRender = read('src/lib/server/remotion-render.ts');
const slideScene = read('src/components/remotion-composition/src/SlideScene.tsx');
const slideshow = read('src/components/remotion-composition/src/Slideshow.tsx');

test('snapshot images are materialized into imagePath and reach inputProps', () => {
  assert.match(localPptVideo, /job\.snapshotImage = job\.imagePath/);
  assert.match(localPptVideo, /snapshotImage: timing\.snapshotImage/);
  assert.match(slideScene, /slide\.snapshotImage/);
  assert.match(remotionRender, /imageFiles\.set\(slide\.snapshotImage, imageFilename\)/);
  assert.match(remotionRender, /slide\.snapshotImage = imageFilename/);
  assert.match(slideScene, /staticFile\(slide\.snapshotImage\)/);
  assert.match(slideScene, /snapshotSrc \? \(/);
});

test('flags-off fallback still produces page images, never an abstract placeholder', () => {
  assert.match(localPptVideo, /renderSlideSnapshotsFromPdf\(existingPdf, workDir\)/);
  assert.match(localPptVideo, /renderSlideSnapshotsFromDeck\(ppt\.sourceDeckId, workDir, \{ safeHeadless: true \}\)/);
  assert.match(localPptVideo, /buildTextSlideFrame\(job\.slide, job\.index, args\.language\)/);
  assert.match(localPptVideo, /SAL_USE_VCLPLUGIN: 'svp'/);
  assert.match(localPptVideo, /data:image\/svg\+xml;charset=utf-8/);
});

test('duration and lip-sync calculations remain intact', () => {
  assert.match(localPptVideo, /Math\.max\(2\.8, audioDurationSec \+ SLIDE_GAP_SEC\)/);
  assert.match(localPptVideo, /Math\.ceil\(totalDurationSec \* VIDEO_FPS\)/);
  assert.match(localPptVideo, /buildLipSyncManifest\(\{/);
  assert.match(localPptVideo, /lipSyncOpenness: lipSyncSegment\?\.frames \?\? \[\]/);
  assert.match(remotionRender, /composition\.durationInFrames = inputProps\.totalDurationFrames/);
  assert.match(
    slideshow,
    /from=\{slide\.startFrame\}[\s\S]*?durationInFrames=\{audioDurationFrames\}/,
    'audio sequences must keep the original timeline',
  );
});

test('Ken Burns zoom and pan stay in a safe range across pages', () => {
  const origins = new Set<string>();

  for (let index = 0; index < 20; index += 1) {
    for (const localFrame of [0, 15, 90, 300, 900]) {
      const params = getKenBurnsParams({ index, localFrame, durationFrames: 900 });
      assert.ok(params.scale >= 1, `scale below 1 at slide ${index}: ${params.scale}`);
      assert.ok(params.scale <= 1.12, `scale above 1.12 at slide ${index}: ${params.scale}`);
      assert.ok(params.scale <= MAX_KEN_BURNS_SCALE);
      assert.ok(Math.abs(params.translateX) <= 16);
      assert.ok(Math.abs(params.translateY) <= 16);
      origins.add(params.transformOrigin);
    }
  }

  assert.ok(origins.size >= 5, 'transformOrigin should alternate between corners and centre');
});

test('bullet highlight follows narration progress', () => {
  const bulletCount = 4;
  const audioDurationFrames = 300;
  assert.equal(getActiveBulletIndex({ localFrame: 0, audioDurationFrames, bulletCount }), 0);
  assert.equal(getActiveBulletIndex({ localFrame: 149, audioDurationFrames, bulletCount }), 1);
  assert.equal(getActiveBulletIndex({ localFrame: 299, audioDurationFrames, bulletCount }), 3);
  assert.equal(getActiveBulletIndex({ localFrame: 900, audioDurationFrames, bulletCount }), 3);
  assert.equal(getActiveBulletIndex({ localFrame: 30, audioDurationFrames, bulletCount: 0 }), -1);
});

test('crossfade ramps 0 → 1 → 0 without shifting slide timing', () => {
  const options = {
    durationFrames: 300,
    crossfadeInFrames: 9,
    crossfadeOutFrames: 9,
  };
  assert.equal(
    getCrossfadeOpacity({ ...options, sequenceFrame: 0, localFrame: -9 }),
    0,
  );
  assert.equal(
    getCrossfadeOpacity({ ...options, sequenceFrame: 9, localFrame: 0 }),
    1,
  );
  assert.equal(
    getCrossfadeOpacity({ ...options, sequenceFrame: 300, localFrame: 291 }),
    1,
  );
  assert.equal(
    getCrossfadeOpacity({ ...options, sequenceFrame: 309, localFrame: 300 }),
    0,
  );
  assert.match(slideshow, /frameOffsetFrames=\{overlapBefore\}/);
  assert.match(slideshow, /crossfadeOutFrames=\{overlapAfter\}/);
});

test('target duration is read from the prompt', async () => {
  const { parseTargetDurationSec } = await import('./local-ppt-video.ts');
  assert.equal(parseTargetDurationSec('讲光合作用，5 分钟'), 300);
  assert.equal(parseTargetDurationSec('a 12-minute lesson'), 720);
  assert.equal(parseTargetDurationSec('no duration here'), undefined);
});
