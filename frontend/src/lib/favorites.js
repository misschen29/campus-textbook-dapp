/**
 * 收藏心愿单（本地浏览器存储）
 * 链上只存交易与评价等核心资产；收藏属于个人偏好，存 localStorage 即可，
 * 切换演示账户时不影响链上数据。
 */
const KEY = "campus_textbook_favorites";
const listeners = new Set();

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw).map(Number) : [];
  } catch {
    return [];
  }
}

function write(ids) {
  localStorage.setItem(KEY, JSON.stringify(ids));
  listeners.forEach((fn) => fn());
}

export function getFavorites() {
  return read();
}

export function isFavorite(id) {
  return read().includes(Number(id));
}

export function toggleFavorite(id) {
  const n = Number(id);
  const cur = read();
  write(cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n]);
}

/** 订阅收藏变化（模块级，供组件刷新） */
export function subscribeFavorites(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
