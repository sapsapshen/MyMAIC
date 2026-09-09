/**
 * Remotion Root — registers the slideshow composition.
 *
 * The `inputProps` are passed at render time from the server-side
 * `renderRemotionComposition` function in `src/lib/server/remotion-render.ts`.
 */

import React from 'react';
import { Composition } from 'remotion';
import { Slideshow } from './Slideshow';
import type { SlideshowProps } from './types';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="Slideshow"
      component={Slideshow as unknown as React.FC<Record<string, unknown>>}
      durationInFrames={300}
      fps={30}
      width={1280}
      height={720}
      defaultProps={{
        title: 'Untitled',
        language: 'en-US',
        slides: [],
        totalDurationFrames: 300,
        width: 1280,
        height: 720,
        fps: 30,
        teacher: {
          name: 'Ms. Lin',
          accentColor: '#2563EB',
        },
      } satisfies SlideshowProps}
    />
  );
};
