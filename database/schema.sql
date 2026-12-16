CREATE TABLE warehouse (id INTEGER PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL);
CREATE TABLE amazon_purchase_imports (
  id TEXT PRIMARY KEY NOT NULL,
  imported_at TEXT NOT NULL,
  payload TEXT NOT NULL
);
