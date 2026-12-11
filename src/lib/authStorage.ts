export const AUTH_TOKEN_STORAGE_KEY = "docsearch.access_token";

export interface AuthStorage {
  getToken(): string | null;
  setToken(token: string): void;
  clear(): void;
}

export function createAuthStorage(storage: Storage = window.sessionStorage): AuthStorage {
  return {
    getToken: () => storage.getItem(AUTH_TOKEN_STORAGE_KEY),
    setToken: (token) => storage.setItem(AUTH_TOKEN_STORAGE_KEY, token),
    clear: () => storage.removeItem(AUTH_TOKEN_STORAGE_KEY),
  };
}
