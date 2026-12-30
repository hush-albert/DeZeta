import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";

import {
  createLedgerDatabase,
  LedgerRepository,
} from "@dezeta/ledger-core";
import {
  ApiErrorSchema,
  AppendSubQuestionsResponseSchema,
  CreateChallengeResponseSchema,
  EnrollmentResponseSchema,
  SubmitChallengeResponsesResponseSchema,
  type ChallengeItem,
} from "@dezeta/protocol";
import {
  computeRawData,
  computeSubQuestions,
  generatePinRuleParameters,
} from "@dezeta/variant-core";

import { buildVerifierApp } from "../src/app.ts";

const TEST_ITERATIONS = 1_000;
const PIN = "1234";
const NOW = new Date("2026-12-16T00:00:00.000Z");

interface TestContext {
  app: FastifyInstance;
  database: ReturnType<typeof createLedgerDatabase>;
  clock: { current: Date };
}

const contexts: TestContext[] = [];

function createTestContext(): TestContext {
  const clock = { current: NOW };
  const database = createLedgerDatabase();
  const app = buildVerifierApp({
    ledger: new LedgerRepository(database),
    now: () => clock.current,
  });
  const context = { app, database, clock };
  contexts.push(context);
  return context;
}

afterEach(async () => {
  for (const context of contexts.splice(0)) {
    await context.app.close();
    context.database.close();
  }
});

async function enroll(
  context: TestContext,
  identityCode: string,
  count = 32,
) {
  const pinRules = generatePinRuleParameters(count);
  const subQuestions = await computeSubQuestions(PIN, pinRules, {
    iterations: TEST_ITERATIONS,
  });
  const response = await context.app.inject({
    method: "POST",
    url: "/api/v1/enrollments",
    payload: { identityCode, subQuestions },
  });
  expect(response.statusCode).toBe(201);
  return {
    subjectId: EnrollmentResponseSchema.parse(response.json()).subjectId,
    manageToken: EnrollmentResponseSchema.parse(response.json()).manageToken,
    subQuestions,
  };
}

async function createChallenge(context: TestContext, identityCode: string) {
  const response = await context.app.inject({
    method: "POST",
    url: "/api/v1/challenges",
    payload: { identityCode },
  });
  expect(response.statusCode).toBe(200);
  return CreateChallengeResponseSchema.parse(response.json());
}

async function submitAnswers(
  context: TestContext,
  challengeId: string,
  items: readonly ChallengeItem[],
  pin = PIN,
) {
  const responses = await Promise.all(
    items.map(async (item) => ({
      position: item.position,
      rawdata: await computeRawData(pin, item.pin, {
        iterations: TEST_ITERATIONS,
      }),
    })),
  );
  return context.app.inject({
    method: "POST",
    url: `/api/v1/challenges/${challengeId}/responses`,
    payload: { responses },
  });
}

describe("verifier-api 註冊", () => {
  it("健康檢查與註冊成功，重複身份代碼回 409", async () => {
    const context = createTestContext();
    const health = await context.app.inject({
      method: "GET",
      url: "/api/v1/health",
    });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ ok: true });

    const enrolled = await enroll(context, "alice");
    expect(enrolled.manageToken).toMatch(/^[0-9a-f]{64}$/);
    expect(enrolled.subQuestions).toHaveLength(32);

    const duplicate = await context.app.inject({
      method: "POST",
      url: "/api/v1/enrollments",
      payload: {
        identityCode: "alice",
        subQuestions: enrolled.subQuestions,
      },
    });
    expect(duplicate.statusCode).toBe(409);
    expect(ApiErrorSchema.parse(duplicate.json()).error.code).toBe(
      "SUBJECT_EXISTS",
    );
  });

  it("只接受含有 pin/garbler/rawdata 的子題封包", async () => {
    const context = createTestContext();
    const response = await context.app.inject({
      method: "POST",
      url: "/api/v1/enrollments",
      payload: {
        identityCode: "alice",
        subQuestions: [
          {
            pin: 1394,
            garbler: null,
            rawdata: "A".repeat(40),
            pinCode: "1234",
          },
        ],
      },
    });
    expect(response.statusCode).toBe(400);
    expect(ApiErrorSchema.parse(response.json()).error.code).toBe(
      "INVALID_PACKET",
    );
  });

  it("使用管理權杖追加子題；沒有或錯誤的權杖會被拒絕", async () => {
    const context = createTestContext();
    const enrolled = await enroll(context, "alice");
    const extraSubQuestions = await computeSubQuestions(
      PIN,
      generatePinRuleParameters(4),
      { iterations: TEST_ITERATIONS },
    );

    const noToken = await context.app.inject({
      method: "POST",
      url: `/api/v1/subjects/${enrolled.subjectId}/sub-questions`,
      payload: { subQuestions: extraSubQuestions },
    });
    expect(noToken.statusCode).toBe(401);

    const badToken = await context.app.inject({
      method: "POST",
      url: `/api/v1/subjects/${enrolled.subjectId}/sub-questions`,
      headers: { authorization: `Bearer ${"0".repeat(64)}` },
      payload: { subQuestions: extraSubQuestions },
    });
    expect(badToken.statusCode).toBe(401);

    const appended = await context.app.inject({
      method: "POST",
      url: `/api/v1/subjects/${enrolled.subjectId}/sub-questions`,
      headers: { authorization: `Bearer ${enrolled.manageToken}` },
      payload: { subQuestions: extraSubQuestions },
    });
    expect(appended.statusCode).toBe(201);
    expect(
      AppendSubQuestionsResponseSchema.parse(appended.json()).storedCount,
    ).toBe(4);
  });
});

describe("verifier-api 模式 B 挑戰", () => {
  it("挑戰固定 4 題，只回 position/pin/garbler，不回 rawdata", async () => {
    const context = createTestContext();
    await enroll(context, "alice");
    const challenge = await createChallenge(context, "alice");

    expect(challenge.items).toHaveLength(4);
    expect(new Set(challenge.items.map((item) => item.position))).toEqual(
      new Set([0, 1, 2, 3]),
    );
    for (const item of challenge.items) {
      expect(Object.keys(item).sort()).toEqual([
        "garbler",
        "pin",
        "position",
      ]);
      expect(item.garbler).toBeNull();
    }

    const rawResponse = await context.app.inject({
      method: "POST",
      url: "/api/v1/challenges",
      payload: { identityCode: "alice" },
    });
    expect(rawResponse.body).not.toContain("rawdata");
    expect(rawResponse.body).not.toContain("answer_mask");
  });

  it("正確 PIN 回傳 4 題全中，成功後不能重播", async () => {
    const context = createTestContext();
    await enroll(context, "alice");
    const challenge = await createChallenge(context, "alice");
    const response = await submitAnswers(
      context,
      challenge.challengeId,
      challenge.items,
    );

    expect(response.statusCode).toBe(200);
    expect(
      SubmitChallengeResponsesResponseSchema.parse(response.json()).passed,
    ).toBe(true);

    const replay = await submitAnswers(
      context,
      challenge.challengeId,
      challenge.items,
    );
    expect(replay.statusCode).toBe(409);
    expect(ApiErrorSchema.parse(replay.json()).error.code).toBe(
      "CHALLENGE_CONSUMED",
    );
  });

  it("錯誤 PIN 不會通過", async () => {
    const context = createTestContext();
    await enroll(context, "alice");
    const challenge = await createChallenge(context, "alice");
    const response = await submitAnswers(
      context,
      challenge.challengeId,
      challenge.items,
      "9999",
    );

    expect(response.statusCode).toBe(200);
    expect(
      SubmitChallengeResponsesResponseSchema.parse(response.json()).passed,
    ).toBe(false);
  });

  it("缺少 position、重複 position 或未涵蓋全部題目皆回 400", async () => {
    const context = createTestContext();
    await enroll(context, "alice");
    const challenge = await createChallenge(context, "alice");
    const rawdata = "A".repeat(40);

    const missingPosition = await context.app.inject({
      method: "POST",
      url: `/api/v1/challenges/${challenge.challengeId}/responses`,
      payload: {
        responses: [
          { position: 0, rawdata },
          { position: 1, rawdata },
          { position: 2, rawdata },
        ],
      },
    });
    expect(missingPosition.statusCode).toBe(400);
    expect(ApiErrorSchema.parse(missingPosition.json()).error.code).toBe(
      "INVALID_PACKET",
    );

    const duplicatePosition = await context.app.inject({
      method: "POST",
      url: `/api/v1/challenges/${challenge.challengeId}/responses`,
      payload: {
        responses: [
          { position: 0, rawdata },
          { position: 0, rawdata },
          { position: 2, rawdata },
          { position: 3, rawdata },
        ],
      },
    });
    expect(duplicatePosition.statusCode).toBe(400);
    expect(ApiErrorSchema.parse(duplicatePosition.json()).error.code).toBe(
      "INVALID_PACKET",
    );
  });

  it("缺少必要子題時不能建立挑戰", async () => {
    const context = createTestContext();
    await enroll(context, "alice", 3);
    const response = await context.app.inject({
      method: "POST",
      url: "/api/v1/challenges",
      payload: { identityCode: "alice" },
    });
    expect(response.statusCode).toBe(400);
    expect(ApiErrorSchema.parse(response.json()).error.code).toBe(
      "INSUFFICIENT_SUB_QUESTIONS",
    );
  });
});

describe("verifier-api 時效與鎖定", () => {
  it("超過 120 秒的挑戰回 410 CHALLENGE_EXPIRED", async () => {
    const context = createTestContext();
    await enroll(context, "alice");
    const challenge = await createChallenge(context, "alice");

    context.clock.current = new Date(NOW.getTime() + 120_001);
    const response = await submitAnswers(
      context,
      challenge.challengeId,
      challenge.items,
    );
    expect(response.statusCode).toBe(410);
    expect(ApiErrorSchema.parse(response.json()).error.code).toBe(
      "CHALLENGE_EXPIRED",
    );
  });

  it("連續 5 次失敗後鎖定 60 秒，解鎖後可再挑戰", async () => {
    const context = createTestContext();
    await enroll(context, "alice");

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const challenge = await createChallenge(context, "alice");
      const response = await submitAnswers(
        context,
        challenge.challengeId,
        challenge.items,
        "9999",
      );
      expect(response.statusCode).toBe(200);
      expect(
        SubmitChallengeResponsesResponseSchema.parse(response.json()).passed,
      ).toBe(false);
    }

    const locked = await context.app.inject({
      method: "POST",
      url: "/api/v1/challenges",
      payload: { identityCode: "alice" },
    });
    expect(locked.statusCode).toBe(429);
    expect(ApiErrorSchema.parse(locked.json()).error.code).toBe(
      "RATE_LIMITED",
    );

    context.clock.current = new Date(NOW.getTime() + 60_001);
    const unlocked = await createChallenge(context, "alice");
    expect(unlocked.items).toHaveLength(4);
  });
});
