import path from 'node:path';

export const VIDEO_PPT_STORAGE_DIR = path.join(/* turbopackIgnore: true */ process.cwd(), '.tmp', 'video-generation', 'ppt');
export const REMOTION_COMPOSITION_DIR = path.join(/* turbopackIgnore: true */ process.cwd(), 'src', 'components', 'remotion-composition');
