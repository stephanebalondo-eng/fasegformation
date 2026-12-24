import assert from "node:assert/strict";
import { test } from "node:test";

process.env.DATABASE_URL ||= "postgresql://test:test@127.0.0.1/test";
const { bindParameters, translateSql } = await import("./database.mjs");

test("translates case-insensitive comparisons and sorting for PostgreSQL", () => {
  assert.equal(
    translateSql("SELECT id FROM services WHERE slug = ? COLLATE NOCASE"),
    "SELECT id FROM services WHERE lower(slug) = lower(?)",
  );
  assert.equal(
    translateSql("SELECT id FROM services ORDER BY p.name COLLATE NOCASE"),
    "SELECT id FROM services ORDER BY lower(p.name)",
  );
});

test("translates conflict-ignoring inserts to PostgreSQL conflict handling", () => {
  assert.equal(
    translateSql("INSERT OR IGNORE INTO reactions (post_id, visitor_key) VALUES (?, ?)"),
    "INSERT INTO reactions (post_id, visitor_key) VALUES (?, ?) ON CONFLICT DO NOTHING",
  );
});

test("binds positional and named SQL parameters and rejects mismatches", () => {
  assert.deepEqual(bindParameters("SELECT * FROM users WHERE id = ? AND email = ?", ["u1", "a@b.c"]), {
    query: "SELECT * FROM users WHERE id = $1 AND email = $2",
    values: ["u1", "a@b.c"],
  });
  assert.deepEqual(bindParameters("SELECT * FROM users WHERE id = @userId", [{ userId: "u1" }]), {
    query: "SELECT * FROM users WHERE id = $1",
    values: ["u1"],
  });
  assert.throws(() => bindParameters("SELECT * FROM users WHERE id = ?", []), /parameter count mismatch/i);
});
