export interface WebCredentials {
  user_id: string;
  api_key: string;
}

const STORAGE_KEY = 'r34_web_creds';

export function getWebCredentials(): WebCredentials | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WebCredentials> | null;
    if (
      !parsed ||
      typeof parsed.user_id !== 'string' ||
      !parsed.user_id ||
      typeof parsed.api_key !== 'string' ||
      !parsed.api_key
    ) {
      return null;
    }
    return { user_id: parsed.user_id, api_key: parsed.api_key };
  } catch {
    return null;
  }
}

export function setWebCredentials(credentials: WebCredentials): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(credentials));
}

export function clearWebCredentials(): void {
  localStorage.removeItem(STORAGE_KEY);
}
