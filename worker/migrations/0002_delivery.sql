-- Publish, rollback and pruning share KV keys. Only one operator may change them at a time.
CREATE TABLE delivery_lease (
  id INTEGER PRIMARY KEY CHECK(id=1),
  owner TEXT NOT NULL,
  expires INTEGER NOT NULL
);
