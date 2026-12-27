export type SyncRecord = Record<string, unknown>;

function isRecord(value: unknown): value is SyncRecord {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function pythonInt(value: unknown): number {
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'number') return Number.isFinite(value) ? Math.trunc(value) : 0;
  if (typeof value === 'string' && /^[+-]?\d+$/.test(value.trim())) {
    return Number.parseInt(value, 10) || 0;
  }
  return 0;
}

function pythonEqual(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (
    (typeof left === 'number' || typeof left === 'boolean') &&
    (typeof right === 'number' || typeof right === 'boolean')
  ) {
    return Number(left) === Number(right);
  }
  return false;
}

function valueOrDefault(record: SyncRecord, key: string, fallback: unknown): unknown {
  return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : fallback;
}

function deepEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) || Array.isArray(right)) {
    return (
      Array.isArray(left) &&
      Array.isArray(right) &&
      left.length === right.length &&
      left.every((value, index) => deepEqual(value, right[index]))
    );
  }
  if (!isRecord(left) || !isRecord(right)) return false;
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  return (
    leftKeys.length === rightKeys.length &&
    leftKeys.every((key) => Object.prototype.hasOwnProperty.call(right, key) && deepEqual(left[key], right[key]))
  );
}

export function activeOnly<T extends SyncRecord>(records: T[] | null | undefined): T[] {
  return (records || []).filter((record) => record.is_deleted === undefined || record.is_deleted === 0 || record.is_deleted === false);
}

export function mergeFavorites<T extends SyncRecord>(local: T[] | null | undefined, remote: T[] | null): T[] {
  if (remote === null) return [...(local || [])];
  const merged = [...remote];
  const remoteChanges = new Map(remote.map((favorite) => [String(favorite.id), pythonInt(favorite.change)]));

  for (const favorite of local || []) {
    const id = String(favorite.id);
    if (!remoteChanges.has(id)) {
      merged.push(favorite);
    } else if (pythonInt(favorite.change) > (remoteChanges.get(id) || 0)) {
      for (let index = merged.length - 1; index >= 0; index--) {
        if (String(merged[index].id) === id) merged.splice(index, 1);
      }
      merged.push(favorite);
    }
  }
  return merged;
}

export function areFavoritesEqual(left: SyncRecord[] | null, right: SyncRecord[] | null): boolean {
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
  const byId = new Map(left.filter(isRecord).map((favorite) => [String(favorite.id), favorite] as const));
  for (const favorite of right) {
    if (!isRecord(favorite)) return false;
    const previous = byId.get(String(favorite.id));
    if (
      !previous ||
      !pythonEqual(valueOrDefault(favorite, 'change', 0), valueOrDefault(previous, 'change', 0)) ||
      !pythonEqual(valueOrDefault(favorite, 'is_deleted', 0), valueOrDefault(previous, 'is_deleted', 0))
    ) {
      return false;
    }
  }
  return true;
}

function puzzleKey(puzzle: SyncRecord): string {
  const post = isRecord(puzzle.post) ? puzzle.post : {};
  return String(puzzle.postId || puzzle.id || post.id || '');
}

function puzzleTouchMs(puzzle: SyncRecord): number {
  const change = pythonInt(puzzle.change);
  const rawUpdated = puzzle.lastUpdated;
  const updated = rawUpdated ? Date.parse(String(rawUpdated)) : Number.NaN;
  return Math.max(change, Number.isFinite(updated) ? updated : 0);
}

function puzzleEqualityKey(puzzle: SyncRecord): string {
  const id = Object.prototype.hasOwnProperty.call(puzzle, 'postId')
    ? puzzle.postId
    : valueOrDefault(puzzle, 'id', '');
  return String(id);
}

export function mergePuzzleLists(remote: SyncRecord[] | null | undefined, local: SyncRecord[] | null | undefined): SyncRecord[] {
  const merged = new Map<string, SyncRecord>();
  for (const puzzle of remote || []) {
    if (!isRecord(puzzle)) continue;
    const key = puzzleKey(puzzle);
    if (key) merged.set(key, puzzle);
  }
  for (const puzzle of local || []) {
    if (!isRecord(puzzle)) continue;
    const key = puzzleKey(puzzle);
    if (!key) continue;
    const current = merged.get(key);
    if (!current || puzzleTouchMs(puzzle) > puzzleTouchMs(current)) merged.set(key, puzzle);
  }
  return Array.from(merged.values());
}

export function optimizePuzzles(puzzles: unknown): SyncRecord[] {
  if (!Array.isArray(puzzles)) return [];
  const optimized: SyncRecord[] = [];
  for (const value of puzzles) {
    if (!isRecord(value)) continue;
    const post = isRecord(value.post) ? value.post : {};
    const postId = value.postId || value.id || post.id;
    if (!postId) continue;

    const imageUrl = value.imageUrl || value.thumbnail || post.sample_url || post.file_url || post.preview_url;
    const width = value.width || post.width || 1000;
    const height = value.height || post.height || 1000;
    const dimension = (raw: unknown): number => (/^\d+$/.test(String(raw)) ? Number.parseInt(String(raw), 10) : 1000);
    optimized.push({
      postId: String(postId),
      imageUrl: imageUrl || '',
      width: dimension(width),
      height: dimension(height),
      variants: Object.prototype.hasOwnProperty.call(value, 'variants') ? value.variants : [],
      lastUpdated: Object.prototype.hasOwnProperty.call(value, 'lastUpdated') ? value.lastUpdated : '',
      is_deleted: Object.prototype.hasOwnProperty.call(value, 'is_deleted') ? value.is_deleted : 0,
      change: Object.prototype.hasOwnProperty.call(value, 'change') ? value.change : 0,
    });
  }
  return optimized;
}

export function arePuzzlesEqual(left: SyncRecord[] | null, right: SyncRecord[] | null): boolean {
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
  const leftByKey = new Map(left.filter(isRecord).map((puzzle) => [puzzleEqualityKey(puzzle), puzzle] as const));
  const rightByKey = new Map(right.filter(isRecord).map((puzzle) => [puzzleEqualityKey(puzzle), puzzle] as const));
  if (leftByKey.size !== rightByKey.size) return false;

  for (const [key, puzzle] of leftByKey) {
    const other = rightByKey.get(key);
    if (
      !other ||
      !pythonEqual(valueOrDefault(puzzle, 'lastUpdated', ''), valueOrDefault(other, 'lastUpdated', '')) ||
      pythonInt(puzzle.change) !== pythonInt(other.change) ||
      pythonInt(puzzle.is_deleted) !== pythonInt(other.is_deleted) ||
      !deepEqual(puzzle.variants, other.variants)
    ) {
      return false;
    }
  }
  return true;
}
