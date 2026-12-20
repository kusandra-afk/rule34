/**
 * Application Constants and Configuration
 * 1:1 port of R34/static/js/config/constants.js
 */

export const API_ENDPOINTS = {
  RULE34_BASE: 'https://api.rule34.xxx/index.php',
  RULE34_AUTOCOMPLETE: 'https://api.rule34.xxx/autocomplete.php',
  PROXY: '/proxy?url=',
  EXCLUDED_TAGS: '/api/excluded-tags',
  FAVORITES: '/api/favorites',
  SETTINGS: '/api/settings',
  PUZZLE_COMPLETED: '/api/puzzle-completed',
} as const;
