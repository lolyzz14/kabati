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
CREATE TABLE IF NOT EXISTS reacts (
  user_id TEXT NOT NULL,
  item_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  offer INTEGER,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, item_id)
);
CREATE INDEX IF NOT EXISTS reacts_item ON reacts(item_id);
CREATE TABLE IF NOT EXISTS follows (
  user_id TEXT NOT NULL,
  shop_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, shop_id)
);
CREATE INDEX IF NOT EXISTS follows_shop ON follows(shop_id);
CREATE TABLE IF NOT EXISTS watches (
  user_id TEXT NOT NULL,
  item_id INTEGER NOT NULL,
  at INTEGER,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, item_id)
);
CREATE INDEX IF NOT EXISTS watches_item ON watches(item_id);
CREATE TABLE IF NOT EXISTS buyer_prefs (
  user_id TEXT PRIMARY KEY,
  data TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL,
  shop TEXT,
  item INTEGER,
  text TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  instant INTEGER NOT NULL DEFAULT 0,
  pushed INTEGER NOT NULL DEFAULT 0,
  seen INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS notes_user ON notes(user_id, created_at);
CREATE TABLE IF NOT EXISTS push_subs (
  endpoint TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS push_user ON push_subs(user_id);
CREATE TABLE IF NOT EXISTS pro_periods (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  type TEXT,
  start TEXT NOT NULL,
  end_at TEXT,
  amount INTEGER NOT NULL DEFAULT 0,
  mpesa TEXT,
  msg TEXT,
  status TEXT NOT NULL DEFAULT 'ok',
  reason TEXT,
  created_at INTEGER NOT NULL,
  decided_at INTEGER
);
CREATE INDEX IF NOT EXISTS pro_periods_shop ON pro_periods(shop_id);
CREATE UNIQUE INDEX IF NOT EXISTS pro_periods_mpesa ON pro_periods(mpesa) WHERE mpesa IS NOT NULL;
CREATE TABLE IF NOT EXISTS pro_stk (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id TEXT NOT NULL,
  type TEXT NOT NULL,
  amount INTEGER NOT NULL,
  phone TEXT NOT NULL,
  checkout TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'waiting',
  result TEXT,
  mpesa TEXT,
  last_q INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS pro_stk_shop ON pro_stk(shop_id);
CREATE TABLE IF NOT EXISTS mpesa_c2b (
  trans_id TEXT PRIMARY KEY,
  amount REAL NOT NULL,
  name TEXT,
  shortcode TEXT,
  at INTEGER NOT NULL,
  used INTEGER
);
CREATE TABLE IF NOT EXISTS config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reqs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  shop_id TEXT NOT NULL,
  buyer_user TEXT,
  status TEXT NOT NULL,
  mpesa TEXT,
  data TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS reqs_shop ON reqs(shop_id, status);
CREATE INDEX IF NOT EXISTS reqs_buyer ON reqs(buyer_user);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  req_id INTEGER NOT NULL,
  shop_id TEXT NOT NULL,
  buyer_user TEXT,
  status TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  dcode TEXT NOT NULL,
  code_tries INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS orders_shop ON orders(shop_id, status);
CREATE INDEX IF NOT EXISTS orders_buyer ON orders(buyer_user);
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
CREATE TABLE IF NOT EXISTS shop_trust (
  shop_id TEXT PRIMARY KEY,
  data TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sold_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_rid INTEGER NOT NULL,
  shop_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  why TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  answered_at INTEGER
);
CREATE INDEX IF NOT EXISTS sold_reports_item ON sold_reports(item_rid, status);
CREATE INDEX IF NOT EXISTS sold_reports_shop ON sold_reports(shop_id, status);
CREATE TABLE IF NOT EXISTS stale_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id TEXT NOT NULL,
  item_rid INTEGER,
  name TEXT,
  code TEXT,
  why TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS stale_log_shop ON stale_log(shop_id, created_at);
CREATE TABLE IF NOT EXISTS shop_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  text TEXT,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS shop_reports_shop ON shop_reports(shop_id, status);
CREATE INDEX IF NOT EXISTS orders_case ON orders(json_extract(data, '$.case.status'));
CREATE TABLE IF NOT EXISTS rider_links (
  token TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  rkey TEXT NOT NULL,
  day TEXT NOT NULL,
  status TEXT NOT NULL,
  name TEXT,
  phone TEXT,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS rider_links_shop ON rider_links(shop_id, rkey, day);
CREATE TABLE IF NOT EXISTS riders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id TEXT NOT NULL,
  rkey TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT,
  plate TEXT,
  used_at INTEGER NOT NULL,
  UNIQUE (shop_id, rkey)
);
CREATE TABLE IF NOT EXISTS errors (
  sig TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  where_ TEXT,
  msg TEXT NOT NULL,
  detail TEXT,
  user_id TEXT,
  phone TEXT,
  n INTEGER NOT NULL DEFAULT 1,
  first_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS errors_last ON errors(last_at);
CREATE TABLE IF NOT EXISTS pilot_invites (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  note TEXT,
  email TEXT,
  shop_id TEXT,
  revoked INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  used_at INTEGER
);
CREATE TABLE IF NOT EXISTS pilot_people (
  email TEXT PRIMARY KEY,
  name TEXT,
  role TEXT NOT NULL,
  invite TEXT,
  via_shop TEXT,
  ip TEXT,
  added_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS pilot_people_new ON pilot_people(added_at, created_at);
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT,
  email TEXT,
  text TEXT NOT NULL,
  where_ TEXT,
  phone TEXT,
  done INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS feedback_new ON feedback(done, created_at);
CREATE TABLE IF NOT EXISTS videos (
  b TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  item_id TEXT,
  dur REAL NOT NULL DEFAULT 0,
  l INTEGER NOT NULL DEFAULT 0,
  s INTEGER NOT NULL DEFAULT 0,
  i INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS videos_item ON videos(item_id);
CREATE INDEX IF NOT EXISTS videos_user ON videos(user_id, created_at);
CREATE TABLE IF NOT EXISTS ig_accounts (
  shop_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  ig_id TEXT NOT NULL,
  username TEXT,
  token TEXT NOT NULL,
  token_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  auto INTEGER NOT NULL DEFAULT 0,
  gap INTEGER NOT NULL DEFAULT 30,
  state TEXT NOT NULL DEFAULT 'ok',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ig_states (
  state TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ig_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  run_at INTEGER NOT NULL,
  status TEXT NOT NULL,
  caption TEXT,
  container TEXT,
  polls INTEGER NOT NULL DEFAULT 0,
  media_id TEXT,
  permalink TEXT,
  error TEXT,
  started_at INTEGER,
  done_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ig_posts_due ON ig_posts(status, run_at);
CREATE INDEX IF NOT EXISTS ig_posts_shop ON ig_posts(shop_id, created_at);
CREATE TABLE IF NOT EXISTS wants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  g TEXT NOT NULL,
  type TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'open',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS wants_user ON wants(user_id, status);
CREATE INDEX IF NOT EXISTS wants_type ON wants(status, g, type);
CREATE TABLE IF NOT EXISTS want_told (
  want_id INTEGER NOT NULL,
  item_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (want_id, item_id)
);
CREATE TABLE IF NOT EXISTS want_offers (
  want_id INTEGER NOT NULL,
  item_id INTEGER NOT NULL,
  shop_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (want_id, item_id)
);
CREATE INDEX IF NOT EXISTS want_offers_shop ON want_offers(shop_id, created_at);
-- Stage 8b: a buyer shares the list of someone they shop for (a link + 4-digit PIN), and that person taps ♥ or ✕.
CREATE TABLE IF NOT EXISTS share_lists (
  code TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  pid TEXT NOT NULL,
  pin TEXT NOT NULL,
  on_ INTEGER NOT NULL DEFAULT 1,
  opens INTEGER NOT NULL DEFAULT 0,
  tries INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  picks TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS share_lists_user ON share_lists(user_id, pid);
CREATE TABLE IF NOT EXISTS counts (
  day TEXT NOT NULL,
  k TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, k)
);
`;

// Columns added after the first release. Each runs once; "duplicate column" errors are ignored.
export const ADD_COLUMNS = [
  "ALTER TABLE shops ADD COLUMN data TEXT NOT NULL DEFAULT '{}'",
  "ALTER TABLE shops ADD COLUMN next_code INTEGER NOT NULL DEFAULT 1",
  "ALTER TABLE items ADD COLUMN updated_at INTEGER",
  "ALTER TABLE users ADD COLUMN welcomed INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE users ADD COLUMN chose_side INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE users ADD COLUMN seen_at INTEGER",
  // Stage 8b: who a save, price alert or alert is for ('' = the buyer; else the name of a person they shop for).
  "ALTER TABLE reacts ADD COLUMN pid TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE watches ADD COLUMN pid TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE notes ADD COLUMN pid TEXT NOT NULL DEFAULT ''",
];
