export const LEGACY_HISTORY_STORAGE_KEY = "truyendex-history";

/** @param {number | null | undefined} userId @returns {string} */
export function getHistoryScope(userId) {
  return userId == null ? "guest" : `user:${userId}`;
}

/** @param {number | null | undefined} userId @returns {string} */
export function getHistoryStorageKey(userId) {
  return `${LEGACY_HISTORY_STORAGE_KEY}:${getHistoryScope(userId)}`;
}
