import {
  applyProviderSecrets,
  DEFAULT_PROVIDER_SECRETS,
  DEFAULT_PROVIDER_SETTINGS,
  extractProviderSecrets,
  normalizeProviderSecrets,
  normalizeProviderSettings,
  stripProviderSecrets,
} from '@/lib/provider-settings';
import type {
  ClassroomPayload,
  DemoClassroom,
  GeneratedClassroomVideo,
  GenerationSession,
  ProviderSecrets,
  ProviderSettings,
} from '@/lib/types';

const SESSION_KEY = 'mymaic:generation-session';
const CLASSROOMS_KEY = 'mymaic:recent-classrooms';
const CLASSROOM_PREFIX = 'mymaic:classroom:';
const CLASSROOM_PPT_PREVIEWS_KEY = 'mymaic:classroom-ppt-previews:v1';
const RECENT_CLASSROOM_VIDEOS_CACHE_KEY = 'mymaic:recent-classroom-videos:v2';
const LEGACY_RECENT_CLASSROOM_VIDEOS_CACHE_KEYS = ['mymaic:recent-classroom-videos'];
const PROVIDER_SETTINGS_KEY = 'mymaic:provider-settings-public';
const PROVIDER_SECRETS_SESSION_KEY = 'mymaic:provider-secrets-session';
const PROVIDER_SECRETS_LOCAL_KEY = 'mymaic:provider-secrets-local';
const GENERATED_CLASSROOM_VIDEOS_KEY = 'mymaic:generated-classroom-videos:v1';

export const RECENT_CLASSROOM_VIDEOS_CACHE_TTL_MS = 1000 * 60 * 60 * 12;

function safeSetItem(storage: Storage, key: string, value: string): void {
  try {
    storage.setItem(key, value);
  } catch (e: unknown) {
    if (e instanceof DOMException && e.name === 'QuotaExceededError') {
      console.warn(`[storage] QuotaExceededError: unable to write key "${key}". Storage quota exceeded.`);
    } else {
      throw e;
    }
  }
}

export interface CachedBilibiliVideoCard {
  id: string;
  title: string;
  url: string;
  thumbnailUrl: string;
  duration: string;
  author: string;
  play: string;
}

export interface CachedRecentClassroomVideosEntry {
  keyword: string;
  updatedAt: number;
  videos: CachedBilibiliVideoCard[];
}

export type RecentClassroomVideosCache = Record<string, CachedRecentClassroomVideosEntry>;

type ClassroomPptPreviewCache = Record<string, {
  updatedAt: number;
  pptPreview: NonNullable<GenerationSession['pptPreview']>;
}>;

function loadClassroomPptPreviewCache(): ClassroomPptPreviewCache {
  if (typeof window === 'undefined') return {};
  const raw = window.localStorage.getItem(CLASSROOM_PPT_PREVIEWS_KEY);
  if (!raw) return {};

  try {
    return JSON.parse(raw) as ClassroomPptPreviewCache;
  } catch {
    return {};
  }
}

function saveClassroomPptPreviewCache(cache: ClassroomPptPreviewCache) {
  if (typeof window === 'undefined') return;
  safeSetItem(window.localStorage, CLASSROOM_PPT_PREVIEWS_KEY, JSON.stringify(cache));
}

export function saveClassroomPptPreview(
  classroomId: string,
  pptPreview: GenerationSession['pptPreview'],
) {
  if (typeof window === 'undefined') return;
  const cache = loadClassroomPptPreviewCache();

  if (!pptPreview) {
    if (cache[classroomId]) {
      delete cache[classroomId];
      saveClassroomPptPreviewCache(cache);
    }
    return;
  }

  cache[classroomId] = {
    updatedAt: Date.now(),
    pptPreview,
  };
  saveClassroomPptPreviewCache(cache);
}

export function loadClassroomPptPreview(classroomId: string): GenerationSession['pptPreview'] {
  if (typeof window === 'undefined') return null;
  const cache = loadClassroomPptPreviewCache();
  return cache[classroomId]?.pptPreview ?? null;
}

export function saveGenerationSession(session: GenerationSession) {
  if (typeof window === 'undefined') return;
  safeSetItem(window.sessionStorage, SESSION_KEY, JSON.stringify(session));
  safeSetItem(window.localStorage, SESSION_KEY, JSON.stringify(session));
  saveClassroomPptPreview(session.classroomId, session.pptPreview ?? null);
}

export function loadGenerationSession(): GenerationSession | null {
  if (typeof window === 'undefined') return null;
  const raw = window.sessionStorage.getItem(SESSION_KEY) ?? window.localStorage.getItem(SESSION_KEY);
  if (!raw) return null;

  try {
    const session = JSON.parse(raw) as GenerationSession;
    safeSetItem(window.sessionStorage, SESSION_KEY, JSON.stringify(session));
    if (session.pptPreview) {
      saveClassroomPptPreview(session.classroomId, session.pptPreview);
    }
    return session;
  } catch {
    return null;
  }
}

export function saveRecentClassroom(classroom: DemoClassroom) {
  if (typeof window === 'undefined') return;
  const items = loadRecentClassrooms().filter((item) => item.id !== classroom.id);
  const next = [classroom, ...items].slice(0, 8);
  safeSetItem(window.localStorage, CLASSROOMS_KEY, JSON.stringify(next));
}

export function loadRecentClassrooms(): DemoClassroom[] {
  if (typeof window === 'undefined') return [];
  const raw = window.localStorage.getItem(CLASSROOMS_KEY);
  if (!raw) return [];

  try {
    return JSON.parse(raw) as DemoClassroom[];
  } catch {
    return [];
  }
}

export function seedRecentClassrooms() {
  if (typeof window === 'undefined') return;
  if (loadRecentClassrooms().length > 0) return;

  const now = Date.now();
  const seed: DemoClassroom[] = [
    {
      id: 'demo-openclaw',
      title: 'OpenClaw Deployment Primer',
      subject: 'CS',
      updatedAt: now - 1000 * 60 * 45,
      sceneCount: 6,
    },
    {
      id: 'demo-flora',
      title: 'Flower Classification Adventure',
      subject: 'Science',
      updatedAt: now - 1000 * 60 * 60 * 26,
      sceneCount: 5,
    },
    {
      id: 'demo-fractions',
      title: 'Pizza Fractions Workshop',
      subject: 'Math',
      updatedAt: now - 1000 * 60 * 60 * 70,
      sceneCount: 7,
    },
  ];

  safeSetItem(window.localStorage, CLASSROOMS_KEY, JSON.stringify(seed));
}

export function saveClassroomSnapshot(classroom: ClassroomPayload) {
  if (typeof window === 'undefined') return;
  safeSetItem(window.localStorage, `${CLASSROOM_PREFIX}${classroom.id}`, JSON.stringify(classroom));
}

export function loadClassroomSnapshot(classroomId: string): ClassroomPayload | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(`${CLASSROOM_PREFIX}${classroomId}`);
  if (!raw) return null;

  try {
    return JSON.parse(raw) as ClassroomPayload;
  } catch {
    return null;
  }
}

export function saveProviderSettings(
  settings: ProviderSettings,
  options?: { persistSecrets?: boolean },
) {
  if (typeof window === 'undefined') return;

  const normalized = normalizeProviderSettings(settings);
  const publicSettings = stripProviderSecrets(normalized);
  const secrets = extractProviderSecrets(normalized);

  safeSetItem(window.localStorage, PROVIDER_SETTINGS_KEY, JSON.stringify(publicSettings));
  safeSetItem(window.sessionStorage, PROVIDER_SECRETS_SESSION_KEY, JSON.stringify(secrets));

  if (options?.persistSecrets) {
    safeSetItem(window.localStorage, PROVIDER_SECRETS_LOCAL_KEY, JSON.stringify(secrets));
  } else {
    window.localStorage.removeItem(PROVIDER_SECRETS_LOCAL_KEY);
  }
}

export function loadProviderSettings(): ProviderSettings {
  if (typeof window === 'undefined') return DEFAULT_PROVIDER_SETTINGS;

  try {
    const rawPublic = window.localStorage.getItem(PROVIDER_SETTINGS_KEY);
    const publicSettings = rawPublic
      ? normalizeProviderSettings(JSON.parse(rawPublic))
      : DEFAULT_PROVIDER_SETTINGS;

    const rawSessionSecrets = window.sessionStorage.getItem(PROVIDER_SECRETS_SESSION_KEY);
    const rawLocalSecrets = window.localStorage.getItem(PROVIDER_SECRETS_LOCAL_KEY);
    const mergedSecrets = rawSessionSecrets || rawLocalSecrets;
    const secrets: ProviderSecrets = mergedSecrets
      ? normalizeProviderSecrets(JSON.parse(mergedSecrets))
      : DEFAULT_PROVIDER_SECRETS;

    return applyProviderSecrets(publicSettings, secrets);
  } catch {
    return DEFAULT_PROVIDER_SETTINGS;
  }
}

export function loadProviderSecretPersistenceFlag(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.localStorage.getItem(PROVIDER_SECRETS_LOCAL_KEY));
}

export function clearProviderSecrets() {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(PROVIDER_SECRETS_SESSION_KEY);
  window.localStorage.removeItem(PROVIDER_SECRETS_LOCAL_KEY);
}

export function loadRecentClassroomVideosCache(): RecentClassroomVideosCache {
  if (typeof window === 'undefined') return {};

  for (const legacyKey of LEGACY_RECENT_CLASSROOM_VIDEOS_CACHE_KEYS) {
    window.localStorage.removeItem(legacyKey);
  }

  const raw = window.localStorage.getItem(RECENT_CLASSROOM_VIDEOS_CACHE_KEY);
  if (!raw) return {};

  try {
    const parsed = JSON.parse(raw) as RecentClassroomVideosCache;
    const now = Date.now();
    const filtered: RecentClassroomVideosCache = {};
    for (const [key, entry] of Object.entries(parsed)) {
      if (now - entry.updatedAt <= RECENT_CLASSROOM_VIDEOS_CACHE_TTL_MS) {
        filtered[key] = entry;
      }
    }
    return filtered;
  } catch {
    return {};
  }
}

export function saveRecentClassroomVideosCache(
  entries: Record<string, { keyword: string; videos: CachedBilibiliVideoCard[] }>,
) {
  if (typeof window === 'undefined') return;

  const current = loadRecentClassroomVideosCache();
  const now = Date.now();

  for (const [classroomId, payload] of Object.entries(entries)) {
    current[classroomId] = {
      keyword: payload.keyword,
      updatedAt: now,
      videos: payload.videos,
    };
  }

  safeSetItem(window.localStorage, RECENT_CLASSROOM_VIDEOS_CACHE_KEY, JSON.stringify(current));
}

export function loadGeneratedClassroomVideos(): Record<string, GeneratedClassroomVideo> {
  if (typeof window === 'undefined') return {};
  const raw = window.localStorage.getItem(GENERATED_CLASSROOM_VIDEOS_KEY);
  if (!raw) return {};

  try {
    return JSON.parse(raw) as Record<string, GeneratedClassroomVideo>;
  } catch {
    return {};
  }
}

export function saveGeneratedClassroomVideo(video: GeneratedClassroomVideo) {
  if (typeof window === 'undefined') return;
  const current = loadGeneratedClassroomVideos();
  current[video.classroomId] = video;
  safeSetItem(window.localStorage, GENERATED_CLASSROOM_VIDEOS_KEY, JSON.stringify(current));
}

export function removeGeneratedClassroomVideo(classroomId: string) {
  if (typeof window === 'undefined') return;
  const current = loadGeneratedClassroomVideos();
  if (!current[classroomId]) return;
  delete current[classroomId];
  safeSetItem(window.localStorage, GENERATED_CLASSROOM_VIDEOS_KEY, JSON.stringify(current));
}

/** 圆桌讨论与课堂答疑的本地快照。
 *
 * 这两块以前只存在组件 state 里，刷新即丢；讨论记录是一次 40 秒的多智能体
 * 产出，丢掉比慢一点更糟。按 classroomId 存，换课堂不会串。
 */
export function saveDiscussionLines(classroomId: string, lines: unknown[]) {
  if (typeof window === 'undefined' || !classroomId) return;
  safeSetItem(window.localStorage, `mymaic-discussion:${classroomId}`, JSON.stringify(lines.slice(-120)));
}

export function loadDiscussionLines<T>(classroomId: string): T[] | null {
  if (typeof window === 'undefined' || !classroomId) return null;
  const raw = window.localStorage.getItem(`mymaic-discussion:${classroomId}`);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch {
    return null;
  }
}
