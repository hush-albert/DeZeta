import type { DatabaseSync } from "node:sqlite";

// 手寫 migration 讓 SQLite schema 可獨立演進；版本以 PRAGMA user_version 追蹤。
const MIGRATIONS: readonly { version: number; sql: string }[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE subjects (
        id TEXT PRIMARY KEY,
        identity_code TEXT NOT NULL UNIQUE,
        manage_token_hash TEXT NOT NULL,
        failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK(failed_attempts >= 0),
        locked_until TEXT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE pin_sub_questions (
        id TEXT PRIMARY KEY,
        subject_id TEXT NOT NULL REFERENCES subjects(id),
        pin_rule INTEGER NOT NULL CHECK(pin_rule >= 0 AND pin_rule <= 4294967295),
        garbler INTEGER NULL CHECK(
          garbler IS NULL OR (garbler >= 0 AND garbler <= 4294967295)
        ),
        rawdata TEXT NOT NULL CHECK(length(rawdata) = 40),
        rule_version INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'retired')),
        created_at TEXT NOT NULL
      );

      CREATE INDEX idx_pin_sub_questions_subject_status
        ON pin_sub_questions(subject_id, status);

      CREATE TABLE challenges (
        id TEXT PRIMARY KEY,
        subject_id TEXT NOT NULL REFERENCES subjects(id),
        mode TEXT NOT NULL DEFAULT 'B' CHECK(mode = 'B'),
        required_count INTEGER NOT NULL CHECK(required_count > 0),
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK(status IN ('pending', 'consumed', 'expired')),
        issued_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        consumed_at TEXT NULL
      );

      CREATE INDEX idx_challenges_subject_status
        ON challenges(subject_id, status);

      CREATE TABLE challenge_items (
        challenge_id TEXT NOT NULL REFERENCES challenges(id),
        position INTEGER NOT NULL CHECK(position >= 0),
        sub_question_id TEXT NOT NULL REFERENCES pin_sub_questions(id),
        PRIMARY KEY(challenge_id, position)
      );

      CREATE TABLE verification_attempts (
        id TEXT PRIMARY KEY,
        challenge_id TEXT NOT NULL REFERENCES challenges(id),
        submitted_at TEXT NOT NULL,
        passed INTEGER NOT NULL CHECK(passed IN (0, 1)),
        matched_count INTEGER NOT NULL,
        total_count INTEGER NOT NULL,
        reason TEXT NULL
      );

      CREATE INDEX idx_verification_attempts_challenge
        ON verification_attempts(challenge_id);

      CREATE TABLE audit_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_type TEXT NOT NULL,
        subject_id TEXT NULL,
        challenge_id TEXT NULL,
        metadata_json TEXT NULL,
        created_at TEXT NOT NULL
      );
    `,
  },
];

export function applyMigrations(database: DatabaseSync): void {
  const currentVersion = Number(
    (
      database.prepare("PRAGMA user_version").get() as
        | { user_version?: number | bigint | string }
        | undefined
    )?.user_version ?? 0,
  );

  for (const migration of MIGRATIONS) {
    if (migration.version <= currentVersion) continue;

    database.exec("BEGIN IMMEDIATE");
    try {
      database.exec(migration.sql);
      database.exec(`PRAGMA user_version = ${migration.version}`);
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }
}
