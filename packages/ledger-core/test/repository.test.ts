import { afterEach, describe, expect, it } from "vitest";

import {
  createLedgerDatabase,
  LedgerRepository,
} from "../src/index.ts";

const NOW = "2026-12-16T00:00:00.000Z";
const RAW_A = "A".repeat(40);
const RAW_B = "B".repeat(40);

const contexts: ReturnType<typeof createContext>[] = [];

function createContext() {
  const database = createLedgerDatabase();
  const repository = new LedgerRepository(database);
  return { database, repository };
}

afterEach(() => {
  for (const context of contexts.splice(0)) {
    context.database.close();
  }
});

describe("LedgerRepository", () => {
  it("以交易建立 subject 與子題，並可用身份代碼查回", () => {
    const context = createContext();
    contexts.push(context);

    const { subjectId } = context.repository.createSubjectWithSubQuestions({
      identityCode: "alice",
      manageTokenHash: "hash",
      now: NOW,
      subQuestions: [
        { pin: 1394, garbler: null, rawdata: RAW_A },
        { pin: 802, garbler: null, rawdata: RAW_B },
      ],
    });

    expect(context.repository.findSubjectByIdentityCode("alice")).toMatchObject(
      {
        id: subjectId,
        identityCode: "alice",
        failedAttempts: 0,
        lockedUntil: null,
      },
    );
    expect(
      context.repository.listActiveSubQuestions(subjectId),
    ).toHaveLength(2);
  });

  it("身份代碼重複時由 UNIQUE 約束拒絕整筆交易", () => {
    const context = createContext();
    contexts.push(context);

    context.repository.createSubjectWithSubQuestions({
      identityCode: "alice",
      manageTokenHash: "hash",
      now: NOW,
      subQuestions: [{ pin: 1, garbler: null, rawdata: RAW_A }],
    });

    expect(() =>
      context.repository.createSubjectWithSubQuestions({
        identityCode: "alice",
        manageTokenHash: "other",
        now: NOW,
        subQuestions: [{ pin: 2, garbler: null, rawdata: RAW_B }],
      }),
    ).toThrow();
    expect(context.repository.findSubjectByIdentityCode("alice")).toMatchObject(
      { manageTokenHash: "hash" },
    );
  });

  it("建立挑戰後可讀回依 position 排序的子題", () => {
    const context = createContext();
    contexts.push(context);

    const { subjectId } = context.repository.createSubjectWithSubQuestions({
      identityCode: "alice",
      manageTokenHash: "hash",
      now: NOW,
      subQuestions: [
        { pin: 11, garbler: null, rawdata: RAW_A },
        { pin: 22, garbler: null, rawdata: RAW_B },
      ],
    });
    const subQuestions =
      context.repository.listActiveSubQuestions(subjectId);
    const pin22 = subQuestions.find((item) => item.pinRule === 22)!;
    const pin11 = subQuestions.find((item) => item.pinRule === 11)!;

    const { challengeId } = context.repository.createChallenge({
      subjectId,
      requiredCount: 2,
      issuedAt: NOW,
      expiresAt: "2026-12-16T00:02:00.000Z",
      subQuestionIds: [pin22.id, pin11.id],
    });

    const challenge =
      context.repository.getChallengeWithItems(challengeId);
    expect(challenge?.requiredCount).toBe(2);
    expect(challenge?.items.map((item) => item.position)).toEqual([0, 1]);
    expect(challenge?.items.map((item) => item.pinRule)).toEqual([22, 11]);
    expect(challenge?.items.map((item) => item.rawdata)).toEqual([
      RAW_B,
      RAW_A,
    ]);
  });
});
