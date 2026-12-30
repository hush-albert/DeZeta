import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { PIN_RULE_VERSION, type PinSubQuestion } from "@dezeta/protocol";

import type {
  ChallengeRecord,
  ChallengeWithItems,
  StoredSubQuestion,
  SubjectRecord,
  VerificationAttemptInput,
} from "./types.ts";

interface SubjectRow {
  id: string;
  identity_code: string;
  manage_token_hash: string;
  failed_attempts: number | bigint;
  locked_until: string | null;
  created_at: string;
}

interface SubQuestionRow {
  id: string;
  pin_rule: number | bigint;
  garbler: number | bigint | null;
  rawdata: string;
}

interface ChallengeRow {
  id: string;
  subject_id: string;
  mode: "B";
  required_count: number | bigint;
  status: "pending" | "consumed" | "expired";
  issued_at: string;
  expires_at: string;
  consumed_at: string | null;
}

interface ChallengeItemRow extends SubQuestionRow {
  position: number | bigint;
}

function mapSubject(row: SubjectRow): SubjectRecord {
  return {
    id: row.id,
    identityCode: row.identity_code,
    manageTokenHash: row.manage_token_hash,
    failedAttempts: Number(row.failed_attempts),
    lockedUntil: row.locked_until,
    createdAt: row.created_at,
  };
}

function mapSubQuestion(row: SubQuestionRow): StoredSubQuestion {
  return {
    id: row.id,
    pinRule: Number(row.pin_rule),
    garbler: row.garbler === null ? null : Number(row.garbler),
    rawdata: row.rawdata,
  };
}

function mapChallenge(row: ChallengeRow): ChallengeRecord {
  return {
    id: row.id,
    subjectId: row.subject_id,
    mode: row.mode,
    requiredCount: Number(row.required_count),
    status: row.status,
    issuedAt: row.issued_at,
    expiresAt: row.expires_at,
    consumedAt: row.consumed_at,
  };
}

function transaction<T>(database: DatabaseSync, work: () => T): T {
  database.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    database.exec("COMMIT");
    return result;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

export class LedgerRepository {
  private readonly database: DatabaseSync;

  constructor(database: DatabaseSync) {
    this.database = database;
  }

  findSubjectByIdentityCode(identityCode: string): SubjectRecord | undefined {
    const row = this.database
      .prepare(
        `SELECT id, identity_code, manage_token_hash, failed_attempts,
                locked_until, created_at
           FROM subjects
          WHERE identity_code = ?`,
      )
      .get(identityCode) as SubjectRow | undefined;
    return row ? mapSubject(row) : undefined;
  }

  findSubjectById(subjectId: string): SubjectRecord | undefined {
    const row = this.database
      .prepare(
        `SELECT id, identity_code, manage_token_hash, failed_attempts,
                locked_until, created_at
           FROM subjects
          WHERE id = ?`,
      )
      .get(subjectId) as SubjectRow | undefined;
    return row ? mapSubject(row) : undefined;
  }

  createSubjectWithSubQuestions(input: {
    identityCode: string;
    manageTokenHash: string;
    now: string;
    subQuestions: readonly PinSubQuestion[];
  }): { subjectId: string } {
    const subjectId = randomUUID();
    transaction(this.database, () => {
      this.database
        .prepare(
          `INSERT INTO subjects
             (id, identity_code, manage_token_hash, failed_attempts,
              locked_until, created_at)
           VALUES (?, ?, ?, 0, NULL, ?)`,
        )
        .run(
          subjectId,
          input.identityCode,
          input.manageTokenHash,
          input.now,
        );

      this.insertSubQuestions(subjectId, input.subQuestions, input.now);
      this.insertAudit(
        "subject_enrolled",
        subjectId,
        null,
        { subQuestionCount: input.subQuestions.length },
        input.now,
      );
    });
    return { subjectId };
  }

  appendSubQuestions(input: {
    subjectId: string;
    now: string;
    subQuestions: readonly PinSubQuestion[];
  }): { storedCount: number } {
    transaction(this.database, () => {
      this.insertSubQuestions(
        input.subjectId,
        input.subQuestions,
        input.now,
      );
      this.insertAudit(
        "sub_questions_appended",
        input.subjectId,
        null,
        { subQuestionCount: input.subQuestions.length },
        input.now,
      );
    });
    return { storedCount: input.subQuestions.length };
  }

  listActiveSubQuestions(subjectId: string): StoredSubQuestion[] {
    const rows = this.database
      .prepare(
        `SELECT id, pin_rule, garbler, rawdata
           FROM pin_sub_questions
          WHERE subject_id = ? AND status = 'active'
          ORDER BY created_at, id`,
      )
      .all(subjectId) as unknown as SubQuestionRow[];
    return rows.map(mapSubQuestion);
  }

  createChallenge(input: {
    subjectId: string;
    requiredCount: number;
    issuedAt: string;
    expiresAt: string;
    subQuestionIds: readonly string[];
  }): { challengeId: string } {
    const challengeId = randomUUID();
    transaction(this.database, () => {
      this.database
        .prepare(
          `INSERT INTO challenges
             (id, subject_id, mode, required_count, status, issued_at,
              expires_at, consumed_at)
           VALUES (?, ?, 'B', ?, 'pending', ?, ?, NULL)`,
        )
        .run(
          challengeId,
          input.subjectId,
          input.requiredCount,
          input.issuedAt,
          input.expiresAt,
        );

      const insertItem = this.database.prepare(
        `INSERT INTO challenge_items (challenge_id, position, sub_question_id)
         VALUES (?, ?, ?)`,
      );
      input.subQuestionIds.forEach((subQuestionId, position) => {
        insertItem.run(challengeId, position, subQuestionId);
      });

      this.insertAudit(
        "challenge_created",
        input.subjectId,
        challengeId,
        {
          requiredCount: input.requiredCount,
          questionCount: input.subQuestionIds.length,
        },
        input.issuedAt,
      );
    });
    return { challengeId };
  }

  getChallengeWithItems(
    challengeId: string,
  ): ChallengeWithItems | undefined {
    const challengeRow = this.database
      .prepare(
        `SELECT id, subject_id, mode, required_count, status, issued_at,
                expires_at, consumed_at
           FROM challenges
          WHERE id = ?`,
      )
      .get(challengeId) as ChallengeRow | undefined;
    if (!challengeRow) return undefined;

    const itemRows = this.database
      .prepare(
        `SELECT ci.position, sq.id, sq.pin_rule, sq.garbler, sq.rawdata
           FROM challenge_items ci
           JOIN pin_sub_questions sq ON sq.id = ci.sub_question_id
          WHERE ci.challenge_id = ?
          ORDER BY ci.position`,
      )
      .all(challengeId) as unknown as ChallengeItemRow[];

    return {
      ...mapChallenge(challengeRow),
      items: itemRows.map((row) => ({
        ...mapSubQuestion(row),
        position: Number(row.position),
      })),
    };
  }

  markChallengeExpired(challengeId: string): void {
    this.database
      .prepare(
        `UPDATE challenges
            SET status = 'expired'
          WHERE id = ? AND status = 'pending'`,
      )
      .run(challengeId);
  }

  recordVerificationAttempt(input: VerificationAttemptInput): void {
    transaction(this.database, () => {
      const consumed = this.database
        .prepare(
          `UPDATE challenges
              SET status = 'consumed', consumed_at = ?
            WHERE id = ? AND status = 'pending'`,
        )
        .run(input.submittedAt, input.challengeId);
      if (Number(consumed.changes) !== 1) {
        throw new Error("challenge is not pending");
      }

      this.database
        .prepare(
          `INSERT INTO verification_attempts
             (id, challenge_id, submitted_at, passed, matched_count,
              total_count, reason)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          randomUUID(),
          input.challengeId,
          input.submittedAt,
          input.passed ? 1 : 0,
          input.matchedCount,
          input.totalCount,
          input.reason,
        );

      this.database
        .prepare(
          `UPDATE subjects
              SET failed_attempts = ?, locked_until = ?
            WHERE id = ?`,
        )
        .run(
          input.nextFailedAttempts,
          input.nextLockedUntil,
          input.subjectId,
        );

      this.insertAudit(
        input.passed ? "verification_passed" : "verification_failed",
        input.subjectId,
        input.challengeId,
        {
          matchedCount: input.matchedCount,
          totalCount: input.totalCount,
          reason: input.reason,
        },
        input.submittedAt,
      );
    });
  }

  private insertSubQuestions(
    subjectId: string,
    subQuestions: readonly PinSubQuestion[],
    now: string,
  ): void {
    const insert = this.database.prepare(
      `INSERT INTO pin_sub_questions
         (id, subject_id, pin_rule, garbler, rawdata, rule_version, status,
          created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`,
    );
    for (const subQuestion of subQuestions) {
      insert.run(
        randomUUID(),
        subjectId,
        subQuestion.pin,
        subQuestion.garbler,
        subQuestion.rawdata,
        PIN_RULE_VERSION,
        now,
      );
    }
  }

  private insertAudit(
    eventType: string,
    subjectId: string | null,
    challengeId: string | null,
    metadata: Record<string, unknown>,
    createdAt: string,
  ): void {
    this.database
      .prepare(
        `INSERT INTO audit_events
           (event_type, subject_id, challenge_id, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(
        eventType,
        subjectId,
        challengeId,
        JSON.stringify(metadata),
        createdAt,
      );
  }
}
