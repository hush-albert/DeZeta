import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

import {
  createLedgerDatabase,
  LedgerRepository,
} from "@dezeta/ledger-core";

import { buildVerifierApp } from "./app.ts";

const databasePath = process.env.DEZETA_DB_PATH ?? "./data/dezeta.sqlite";
if (databasePath !== ":memory:") {
  mkdirSync(dirname(databasePath), { recursive: true });
}

const database = createLedgerDatabase(databasePath);
const app = buildVerifierApp({
  ledger: new LedgerRepository(database),
  logger: true,
});

const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? "127.0.0.1";

try {
  await app.listen({ port, host });
} catch (error) {
  app.log.error(error);
  database.close();
  process.exit(1);
}
