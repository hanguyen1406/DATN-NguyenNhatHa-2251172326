export const ACCESS_TOKEN_STORAGE_KEY = "truyen24h_access_token";
export const ACCESS_TOKEN_CHANGE_EVENT = "truyen24h:access-token-change";

export type AccessTokenChangeDetail = {
  token: string | null;
};

let memoryToken: string | null = null;
let hasMemoryToken = false;

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;

  if (hasMemoryToken) return memoryToken;

  try {
    return window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAccessToken(token: string): void {
  const nextToken = token.trim();
  if (!nextToken) {
    clearAccessToken();
    return;
  }
  if (typeof window === "undefined") return;

  memoryToken = nextToken;
  hasMemoryToken = true;

  try {
    window.localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, nextToken);
  } catch {
    // Keep the in-memory token when browser storage is unavailable.
  }

  emitTokenChange(nextToken);
}

export function clearAccessToken(): void {
  if (typeof window === "undefined") return;

  const hadToken = Boolean(getAccessToken());
  memoryToken = null;
  hasMemoryToken = true;

  try {
    window.localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
  } catch {
    // The in-memory value still clears the session for this tab.
  }

  if (hadToken) emitTokenChange(null);
}

export function subscribeToAccessTokenChanges(
  onChange: (token: string | null) => void,
): () => void {
  if (typeof window === "undefined") return () => {};

  const handleCustomEvent = (event: Event) => {
    const detail = (event as CustomEvent<AccessTokenChangeDetail>).detail;
    onChange(detail?.token ?? getAccessToken());
  };

  const handleStorageEvent = (event: StorageEvent) => {
    if (
      event.key !== ACCESS_TOKEN_STORAGE_KEY &&
      event.key !== null
    ) {
      return;
    }

    memoryToken = event.newValue;
    hasMemoryToken = true;
    onChange(memoryToken);
  };

  window.addEventListener(ACCESS_TOKEN_CHANGE_EVENT, handleCustomEvent);
  window.addEventListener("storage", handleStorageEvent);

  return () => {
    window.removeEventListener(ACCESS_TOKEN_CHANGE_EVENT, handleCustomEvent);
    window.removeEventListener("storage", handleStorageEvent);
  };
}

function emitTokenChange(token: string | null): void {
  window.dispatchEvent(
    new CustomEvent<AccessTokenChangeDetail>(ACCESS_TOKEN_CHANGE_EVENT, {
      detail: { token },
    }),
  );
}
