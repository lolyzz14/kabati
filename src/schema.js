// Database tables. Created automatically the first time the server runs.
// Only add new tables or columns here; never change existing ones in place.
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  google_sub TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS email_codes (
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS email_codes_email ON email_codes(email);
CREATE TABLE IF NOT EXISTS shops (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  handle TEXT NOT NULL UNIQUE,
  name TEXT,
  city TEXT,
  area TEXT,
  logo TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  code TEXT,
  name TEXT NOT NULL,
  price INTEGER NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  photos TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'live',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS items_shop ON items(shop_id);
CREATE INDEX IF NOT EXISTS items_status ON items(status, created_at);
CREATE INDEX IF NOT EXISTS shops_owner ON shops(owner_id);
CREATE TABLE IF NOT EXISTS bales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id TEXT NOT NULL,
  name TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS bales_shop ON bales(shop_id);
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT,
  email TEXT,
  text TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS invites (
  user_id TEXT NOT NULL,
  ig TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, ig)
);
CREATE INDEX IF NOT EXISTS invites_ig ON invites(ig);
CREATE TABLE IF NOT EXISTS place_learn (
  typed TEXT NOT NULL,
  name TEXT NOT NULL,
  ci INTEGER NOT NULL,
  cons TEXT NOT NULL DEFAULT '',
  n INTEGER NOT NULL DEFAULT 1,
  last_at INTEGER NOT NULL,
  PRIMARY KEY (typed, name, ci, cons)
);
`;

// Columns added after the first release. Each runs once; "duplicate column" errors are ignored.
export const ADD_COLUMNS = [
  "ALTER TABLE shops ADD COLUMN data TEXT NOT NULL DEFAULT '{}'",
  "ALTER TABLE shops ADD COLUMN next_code INTEGER NOT NULL DEFAULT 1",
  "ALTER TABLE items ADD COLUMN updated_at INTEGER",
  "ALTER TABLE users ADD COLUMN welcomed INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE users ADD COLUMN chose_side INTEGER NOT NULL DEFAULT 0",
];
