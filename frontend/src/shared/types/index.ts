export type Language = 'ru' | 'en';

export type AppMode = 'gallery' | 'profile';

export type TagMode = 'include' | 'exclude';

export interface Post {
  id: string | number;
  file_url?: string;
  sample_url?: string;
  preview_url?: string;
  tags?: string;
  score?: number;
  rating?: string;
  width?: number;
  height?: number;
  source?: string;
  owner?: string;
  change?: number;
  created_at?: string;
  directory?: string | number;
  image?: string;
  [key: string]: unknown;
}

export interface ApiResponse<T = unknown> {
  ok: boolean;
  error?: string;
  message?: string;
  data?: T;
}

export interface LoginResponse {
  ok: boolean;
  error?: string;
}

export interface AppLanguageResponse {
  ok: boolean;
  lang?: Language;
  error?: string;
}
