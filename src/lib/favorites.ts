/**
 * 收藏的课堂存在浏览器里。
 *
 * 没有账号也能收藏是刻意的：课堂本身可能来自本地生成的快照，服务端不一定
 * 有这条记录，把收藏绑到账号反而会让未登录用户点了没反应。清单只存 id 与
 * 标题，打开时仍走正常鉴权。
 */
export interface FavoriteClassroom {
  id: string;
  title: string;
  savedAt: number;
}

const KEY = 'mymaic-favorites';

function read(): FavoriteClassroom[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item.id === 'string') : [];
  } catch {
    return [];
  }
}

export function listFavorites(): FavoriteClassroom[] {
  return read().sort((left, right) => right.savedAt - left.savedAt);
}

export function isFavorite(classroomId: string): boolean {
  return read().some((item) => item.id === classroomId);
}

export function toggleFavorite(classroomId: string, title: string): boolean {
  if (typeof window === 'undefined') return false;
  const current = read();
  const exists = current.some((item) => item.id === classroomId);
  const next = exists
    ? current.filter((item) => item.id !== classroomId)
    : [...current, { id: classroomId, title, savedAt: Date.now() }];
  window.localStorage.setItem(KEY, JSON.stringify(next.slice(-100)));
  return !exists;
}
