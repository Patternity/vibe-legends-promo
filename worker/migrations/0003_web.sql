-- The game for browsers has versions of its own. The one activated last is current.
CREATE TABLE web_builds (
  version TEXT PRIMARY KEY,
  object_key TEXT NOT NULL UNIQUE,
  bytes INTEGER NOT NULL CHECK(bytes>0),
  sha256 TEXT NOT NULL CHECK(length(sha256)=64),
  asset_id TEXT NOT NULL,
  activated_at INTEGER NOT NULL
);
CREATE TRIGGER immutable_web BEFORE UPDATE OF version,object_key,bytes,sha256,asset_id ON web_builds
BEGIN SELECT RAISE(ABORT,'immutable release'); END;
