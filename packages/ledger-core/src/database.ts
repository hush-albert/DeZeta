import { DatabaseSync } from "node:sqlite";

import { applyMigrations } from "./migrations.ts";

export function createLedgerDatabase(filename = ":memory:"): DatabaseSync {
  const database = new DatabaseSync(filename);
  database.exec("PRAGMA foreign_keys = ON;");
  database.exec("PRAGMA busy_timeout = 5000;");
  if (filename !== ":memory:") {
    database.exec("PRAGMA journal_mode = WAL;");
  }
  applyMigrations(database);
  return database;
}
