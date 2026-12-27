CREATE TABLE IF NOT EXISTS classification_cache (
    cache_key TEXT PRIMARY KEY,
    result TEXT NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_classification_cache_updated_at
    ON classification_cache (updated_at);

CREATE TABLE IF NOT EXISTS puzzle_rooms (
    room_id TEXT PRIMARY KEY,
    host_id TEXT NOT NULL,
    host_name TEXT NOT NULL,
    game_type TEXT NOT NULL,
    mode TEXT NOT NULL,
    players INTEGER NOT NULL,
    max_players INTEGER NOT NULL,
    has_password INTEGER NOT NULL DEFAULT 0,
    updated_at REAL NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_puzzle_rooms_updated_at
    ON puzzle_rooms (updated_at);

CREATE INDEX IF NOT EXISTS idx_puzzle_rooms_game_type
    ON puzzle_rooms (game_type);
