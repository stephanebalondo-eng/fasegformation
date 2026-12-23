import Database from "better-sqlite3";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const serverDirectory = dirname(fileURLToPath(import.meta.url));
const projectDirectory = resolve(serverDirectory, "..");
const databasePath = resolve(projectDirectory, process.env.DATABASE_PATH || "./data/faseg.sqlite");

mkdirSync(dirname(databasePath), { recursive: true });

export const db = new Database(databasePath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.pragma("busy_timeout = 5000");

const previousSchemaVersion = db.pragma("user_version", { simple: true });
const schema = readFileSync(resolve(projectDirectory, "database/schema.sqlite.sql"), "utf8");
db.exec(schema);
if (previousSchemaVersion < 3) db.pragma(`user_version = ${previousSchemaVersion}`);

if (previousSchemaVersion === 1) {
  db.pragma("foreign_keys = OFF");
  try {
    db.transaction(() => {
      db.exec(`
        CREATE TABLE administrative_users_new (
          id TEXT PRIMARY KEY,
          email TEXT NOT NULL COLLATE NOCASE UNIQUE,
          nom TEXT NOT NULL,
          postnom TEXT NOT NULL,
          prenom TEXT NOT NULL,
          telephone TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT CHECK (role IN (
            'ministre',
            'vice_ministre',
            'dircab',
            'secretaire',
            'charge_formation',
            'formateur',
            'communication',
            'tresorier',
            'responsable_pedagogique',
            'responsable_technique'
          )),
          status TEXT NOT NULL DEFAULT 'pending'
            CHECK (status IN ('pending', 'active', 'disabled')),
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
          updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
          approved_at TEXT,
          approved_by TEXT REFERENCES administrative_users_new(id),
          CHECK (status != 'active' OR role IS NOT NULL)
        );
        INSERT INTO administrative_users_new
          (id, email, nom, postnom, prenom, telephone, password_hash, role, status, created_at, updated_at, approved_at, approved_by)
        SELECT id, email, nom, postnom, prenom, telephone, password_hash, role, status, created_at, updated_at, approved_at, approved_by
        FROM administrative_users;
        DROP TABLE administrative_users;
        ALTER TABLE administrative_users_new RENAME TO administrative_users;
        PRAGMA user_version = 2;
      `);
    })();
  } finally {
    db.pragma("foreign_keys = ON");
  }
}

if (previousSchemaVersion < 3) {
  const addColumnIfMissing = (table, column, definition) => {
    const columns = db.pragma(`table_info(${table})`);
    if (!columns.some((entry) => entry.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  };

  db.transaction(() => {
    addColumnIfMissing("formations", "registration_fee_cents", "INTEGER NOT NULL DEFAULT 0 CHECK (registration_fee_cents >= 0)");
    addColumnIfMissing("formations", "duration_text", "TEXT NOT NULL DEFAULT ''");
    addColumnIfMissing("formations", "schedule_text", "TEXT NOT NULL DEFAULT ''");
    addColumnIfMissing("formations", "location", "TEXT NOT NULL DEFAULT ''");
    addColumnIfMissing("formations", "delivery_mode", "TEXT NOT NULL DEFAULT 'in_person' CHECK (delivery_mode IN ('in_person', 'online', 'hybrid'))");
    addColumnIfMissing("formations", "modules_json", "TEXT NOT NULL DEFAULT '[]'");
    addColumnIfMissing("enrollments", "privacy_consent_at", "TEXT");
    db.pragma("user_version = 3");
  })();
}

if (previousSchemaVersion < 4) {
  const columns = db.pragma("table_info(enrollments)");
  if (!columns.some((entry) => entry.name === "selected_module")) {
    db.exec("ALTER TABLE enrollments ADD COLUMN selected_module TEXT NOT NULL DEFAULT ''");
  }
  db.pragma("user_version = 4");
}

db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(Math.floor(Date.now() / 1000));
db.prepare("DELETE FROM password_reset_tokens WHERE expires_at <= ?").run(Math.floor(Date.now() / 1000));
