CREATE TABLE testers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  digest TEXT NOT NULL UNIQUE CHECK(length(digest)=64),
  created_at INTEGER NOT NULL,
  expires_at INTEGER,
  revoked_at INTEGER,
  last_used INTEGER,
  issued INTEGER NOT NULL DEFAULT 0,
  started INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE releases (
  version TEXT PRIMARY KEY,
  revision INTEGER NOT NULL DEFAULT 0,
  published_at INTEGER,
  activated_at INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  notes_ru TEXT NOT NULL DEFAULT ''
);
CREATE TABLE current_release (
  id INTEGER PRIMARY KEY CHECK(id=1),
  version TEXT NOT NULL REFERENCES releases(version)
);
-- Activation and the switch to a fully verified snapshot are one statement.
CREATE TRIGGER activate AFTER UPDATE OF activated_at ON releases
WHEN NEW.published_at IS NOT NULL
BEGIN
  INSERT INTO current_release VALUES(1,NEW.version)
    ON CONFLICT(id) DO UPDATE SET version=excluded.version;
END;

CREATE TABLE builds (
  version TEXT NOT NULL REFERENCES releases(version),
  platform TEXT NOT NULL CHECK(platform IN ('windows','linux','macos')),
  object_key TEXT NOT NULL UNIQUE,
  bytes INTEGER NOT NULL CHECK(bytes>0),
  sha256 TEXT NOT NULL CHECK(length(sha256)=64),
  asset_id TEXT NOT NULL,
  PRIMARY KEY(version,platform)
);
CREATE TRIGGER new_build BEFORE INSERT ON builds
WHEN (SELECT published_at FROM releases WHERE version=NEW.version) IS NOT NULL
BEGIN SELECT RAISE(ABORT,'immutable release'); END;
CREATE TRIGGER immutable_build BEFORE UPDATE ON builds
WHEN (SELECT published_at FROM releases WHERE version=OLD.version) IS NOT NULL
BEGIN SELECT RAISE(ABORT,'immutable release'); END;
CREATE TRIGGER keep_build BEFORE DELETE ON builds
WHEN (SELECT published_at FROM releases WHERE version=OLD.version) IS NOT NULL
BEGIN SELECT RAISE(ABORT,'immutable release'); END;
CREATE TRIGGER added AFTER INSERT ON builds
BEGIN UPDATE releases SET revision=revision+1 WHERE version=NEW.version; END;
CREATE TRIGGER changed AFTER UPDATE ON builds
BEGIN UPDATE releases SET revision=revision+1 WHERE version=NEW.version; END;
CREATE TRIGGER removed AFTER DELETE ON builds
BEGIN UPDATE releases SET revision=revision+1 WHERE version=OLD.version; END;

CREATE TABLE grants (
  id TEXT PRIMARY KEY,
  tester TEXT NOT NULL REFERENCES testers(id),
  version TEXT NOT NULL,
  platform TEXT NOT NULL,
  expires INTEGER NOT NULL,
  started INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY(version,platform) REFERENCES builds(version,platform)
);
CREATE INDEX expiration ON grants(expires);
CREATE TRIGGER issued AFTER INSERT ON grants
BEGIN UPDATE testers SET issued=issued+1,last_used=unixepoch() WHERE id=NEW.tester; END;
CREATE TRIGGER started AFTER UPDATE OF started ON grants
WHEN OLD.started=0 AND NEW.started=1
BEGIN UPDATE testers SET started=started+1 WHERE id=NEW.tester; END;
