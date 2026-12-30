import {
  createHash,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";

import Fastify, { type FastifyInstance } from "fastify";

import type {
  LedgerRepository,
  StoredSubQuestion,
  SubjectRecord,
} from "@dezeta/ledger-core";
import {
  AppendSubQuestionsRequestSchema,
  AppendSubQuestionsResponseSchema,
  CreateChallengeRequestSchema,
  CreateChallengeResponseSchema,
  EnrollmentRequestSchema,
  EnrollmentResponseSchema,
  MAX_CHALLENGE_ITEMS,
  SubmitChallengeResponsesRequestSchema,
  SubmitChallengeResponsesResponseSchema,
  type PinSubQuestion,
} from "@dezeta/protocol";

import { ApiError } from "./errors.ts";

export interface VerifierAppOptions {
  ledger: LedgerRepository;
  now?: () => Date;
  challengeTtlMs?: number;
  maxFailedAttempts?: number;
  lockoutMs?: number;
  logger?: boolean;
}

const DEFAULT_CHALLENGE_TTL_MS = 120_000;
const DEFAULT_MAX_FAILED_ATTEMPTS = 5;
const DEFAULT_LOCKOUT_MS = 60_000;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function issueManageToken(): string {
  return randomBytes(32).toString("hex");
}

function constantTimeEqualsHex(left: string, right: string): boolean {
  if (!/^[0-9a-f]{64}$/.test(left) || !/^[0-9a-f]{64}$/.test(right)) {
    return false;
  }
  return timingSafeEqual(
    Buffer.from(left, "hex"),
    Buffer.from(right, "hex"),
  );
}

function constantTimeEqualsRawData(expected: string, actual: string): boolean {
  if (!/^[0-9A-F]{40}$/.test(expected) || !/^[0-9A-F]{40}$/.test(actual)) {
    return false;
  }
  return timingSafeEqual(
    Buffer.from(expected, "hex"),
    Buffer.from(actual, "hex"),
  );
}

function assertUniquePinRules(subQuestions: readonly PinSubQuestion[]): void {
  const seen = new Set<number>();
  for (const subQuestion of subQuestions) {
    if (seen.has(subQuestion.pin)) {
      throw new ApiError(
        400,
        "INVALID_PACKET",
        "同一批子題的 pin 規則參數不可重複",
      );
    }
    seen.add(subQuestion.pin);
  }
}

function pickRandomSubQuestions(
  subQuestions: readonly StoredSubQuestion[],
  count: number,
): StoredSubQuestion[] {
  if (subQuestions.length < count) {
    throw new ApiError(
      400,
      "INSUFFICIENT_SUB_QUESTIONS",
      "有效子題數量不足",
    );
  }

  const shuffled = [...subQuestions];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1);
    const current = shuffled[index]!;
    shuffled[index] = shuffled[swapIndex]!;
    shuffled[swapIndex] = current;
  }
  return shuffled.slice(0, count);
}

function extractBearerToken(header: string | undefined): string {
  if (!header?.startsWith("Bearer ")) {
    throw new ApiError(401, "AUTH_FAILED", "缺少管理權杖");
  }
  const token = header.slice("Bearer ".length);
  if (!/^[0-9a-f]{64}$/.test(token)) {
    throw new ApiError(401, "AUTH_FAILED", "管理權杖格式不正確");
  }
  return token;
}

function isLocked(subject: SubjectRecord, now: Date): boolean {
  return (
    subject.lockedUntil !== null &&
    new Date(subject.lockedUntil).getTime() > now.getTime()
  );
}

export function buildVerifierApp(options: VerifierAppOptions): FastifyInstance {
  const now = options.now ?? (() => new Date());
  const challengeTtlMs =
    options.challengeTtlMs ?? DEFAULT_CHALLENGE_TTL_MS;
  const maxFailedAttempts =
    options.maxFailedAttempts ?? DEFAULT_MAX_FAILED_ATTEMPTS;
  const lockoutMs = options.lockoutMs ?? DEFAULT_LOCKOUT_MS;
  const { ledger } = options;

  const app = Fastify({
    logger: options.logger ?? false,
    bodyLimit: 64 * 1024,
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ApiError) {
      return reply.code(error.statusCode).send({
        error: { code: error.code, message: error.message },
      });
    }

    const statusCode =
      typeof error === "object" && error !== null && "statusCode" in error
        ? (error as { statusCode?: unknown }).statusCode
        : undefined;
    if (statusCode === 400) {
      return reply.code(400).send({
        error: { code: "INVALID_PACKET", message: "封包格式不正確" },
      });
    }

    return reply.code(500).send({
      error: { code: "INTERNAL_ERROR", message: "內部錯誤" },
    });
  });

  app.get("/api/v1/health", async () => ({ ok: true }));

  app.post("/api/v1/enrollments", async (request, reply) => {
    const parsed = EnrollmentRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new ApiError(400, "INVALID_PACKET", "註冊封包格式不正確");
    }
    const body = parsed.data;
    assertUniquePinRules(body.subQuestions);

    if (ledger.findSubjectByIdentityCode(body.identityCode)) {
      throw new ApiError(409, "SUBJECT_EXISTS", "身份代碼已註冊");
    }

    const manageToken = issueManageToken();
    const { subjectId } = ledger.createSubjectWithSubQuestions({
      identityCode: body.identityCode,
      manageTokenHash: hashToken(manageToken),
      now: now().toISOString(),
      subQuestions: body.subQuestions,
    });

    return reply.code(201).send(
      EnrollmentResponseSchema.parse({
        subjectId,
        manageToken,
      }),
    );
  });

  app.post(
    "/api/v1/subjects/:subjectId/sub-questions",
    async (request, reply) => {
      const params = request.params as { subjectId?: string };
      if (!params.subjectId) {
        throw new ApiError(400, "INVALID_PACKET", "缺少 subjectId");
      }

      const subject = ledger.findSubjectById(params.subjectId);
      if (!subject) {
        throw new ApiError(404, "UNKNOWN_SUBJECT", "找不到使用者");
      }

      const token = extractBearerToken(request.headers.authorization);
      if (!constantTimeEqualsHex(hashToken(token), subject.manageTokenHash)) {
        throw new ApiError(401, "AUTH_FAILED", "管理權杖不正確");
      }

      const parsed = AppendSubQuestionsRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new ApiError(400, "INVALID_PACKET", "子題封包格式不正確");
      }
      assertUniquePinRules(parsed.data.subQuestions);

      const result = ledger.appendSubQuestions({
        subjectId: subject.id,
        now: now().toISOString(),
        subQuestions: parsed.data.subQuestions,
      });

      return reply.code(201).send(
        AppendSubQuestionsResponseSchema.parse({
          storedCount: result.storedCount,
        }),
      );
    },
  );

  app.post("/api/v1/challenges", async (request, reply) => {
    const parsed = CreateChallengeRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new ApiError(400, "INVALID_PACKET", "挑戰封包格式不正確");
    }

    const subject = ledger.findSubjectByIdentityCode(
      parsed.data.identityCode,
    );
    if (!subject) {
      throw new ApiError(404, "UNKNOWN_SUBJECT", "找不到使用者");
    }

    const nowDate = now();
    if (isLocked(subject, nowDate)) {
      throw new ApiError(429, "RATE_LIMITED", "嘗試次數過多，請稍後再試");
    }

    const selected = pickRandomSubQuestions(
      ledger.listActiveSubQuestions(subject.id),
      MAX_CHALLENGE_ITEMS,
    );
    const issuedAt = nowDate.toISOString();
    const expiresAt = new Date(
      nowDate.getTime() + challengeTtlMs,
    ).toISOString();

    const { challengeId } = ledger.createChallenge({
      subjectId: subject.id,
      requiredCount: MAX_CHALLENGE_ITEMS,
      issuedAt,
      expiresAt,
      subQuestionIds: selected.map((subQuestion) => subQuestion.id),
    });

    return reply.send(
      CreateChallengeResponseSchema.parse({
        challengeId,
        expiresAt,
        items: selected.map((subQuestion, position) => ({
          position,
          pin: subQuestion.pinRule,
          garbler: subQuestion.garbler,
        })),
      }),
    );
  });

  app.post(
    "/api/v1/challenges/:challengeId/responses",
    async (request, reply) => {
      const params = request.params as { challengeId?: string };
      if (!params.challengeId) {
        throw new ApiError(400, "INVALID_PACKET", "缺少 challengeId");
      }

      const parsed = SubmitChallengeResponsesRequestSchema.safeParse(
        request.body,
      );
      if (!parsed.success) {
        throw new ApiError(400, "INVALID_PACKET", "回應封包格式不正確");
      }

      const positions = new Set(
        parsed.data.responses.map((response) => response.position),
      );
      if (
        positions.size !== MAX_CHALLENGE_ITEMS ||
        parsed.data.responses.length !== MAX_CHALLENGE_ITEMS
      ) {
        throw new ApiError(
          400,
          "INVALID_PACKET",
          "回應必須涵蓋所有挑戰題且 position 不可重複",
        );
      }

      const challenge = ledger.getChallengeWithItems(params.challengeId);
      if (!challenge) {
        throw new ApiError(404, "UNKNOWN_CHALLENGE", "找不到挑戰");
      }
      if (challenge.status === "consumed") {
        throw new ApiError(409, "CHALLENGE_CONSUMED", "挑戰已使用");
      }
      if (challenge.status === "expired") {
        throw new ApiError(410, "CHALLENGE_EXPIRED", "挑戰已過期");
      }

      const nowDate = now();
      if (nowDate.getTime() >= new Date(challenge.expiresAt).getTime()) {
        ledger.markChallengeExpired(challenge.id);
        throw new ApiError(410, "CHALLENGE_EXPIRED", "挑戰已過期");
      }

      const subject = ledger.findSubjectById(challenge.subjectId);
      if (!subject) {
        throw new ApiError(404, "UNKNOWN_SUBJECT", "找不到使用者");
      }
      if (isLocked(subject, nowDate)) {
        throw new ApiError(429, "RATE_LIMITED", "嘗試次數過多，請稍後再試");
      }

      if (challenge.items.length !== challenge.requiredCount) {
        throw new ApiError(500, "INTERNAL_ERROR", "挑戰題數不一致");
      }

      const responseByPosition = new Map(
        parsed.data.responses.map((response) => [
          response.position,
          response.rawdata,
        ]),
      );

      let matchedCount = 0;
      for (const item of challenge.items) {
        const actual = responseByPosition.get(item.position);
        if (
          actual !== undefined &&
          constantTimeEqualsRawData(item.rawdata, actual)
        ) {
          matchedCount += 1;
        }
      }

      const passed =
        matchedCount === challenge.requiredCount &&
        matchedCount === challenge.items.length;

      let nextFailedAttempts = subject.failedAttempts;
      let nextLockedUntil: string | null = null;
      if (passed) {
        nextFailedAttempts = 0;
      } else {
        nextFailedAttempts = subject.failedAttempts + 1;
        if (nextFailedAttempts >= maxFailedAttempts) {
          nextLockedUntil = new Date(
            nowDate.getTime() + lockoutMs,
          ).toISOString();
          nextFailedAttempts = 0;
        }
      }

      ledger.recordVerificationAttempt({
        challengeId: challenge.id,
        subjectId: subject.id,
        submittedAt: nowDate.toISOString(),
        passed,
        matchedCount,
        totalCount: challenge.items.length,
        reason: passed ? null : "AUTH_FAILED",
        nextFailedAttempts,
        nextLockedUntil,
      });

      return reply.send(
        SubmitChallengeResponsesResponseSchema.parse({ passed }),
      );
    },
  );

  return app;
}
