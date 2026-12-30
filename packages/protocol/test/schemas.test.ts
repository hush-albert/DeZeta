import { describe, expect, it } from "vitest";

import {
  AppendSubQuestionsRequestSchema,
  ChallengeItemSchema,
  CreateChallengeResponseSchema,
  EnrollmentRequestSchema,
  MAX_CHALLENGE_ITEMS,
  MAX_SUB_QUESTIONS_PER_SUBJECT,
  PinSubQuestionSchema,
  SubmitChallengeResponsesRequestSchema,
} from "../src/index.ts";

const RAW_DATA = "3DFADB7391E63ACB7BBDE7E4075CAC46BA6E4DC0";

function subQuestion(overrides: Record<string, unknown> = {}) {
  return {
    pin: 1394,
    garbler: null,
    rawdata: RAW_DATA,
    ...overrides,
  };
}

describe("PinSubQuestionSchema", () => {
  it("接受 FIG. 8D 形狀的子題封包", () => {
    expect(PinSubQuestionSchema.parse(subQuestion())).toEqual(
      subQuestion(),
    );
    expect(PinSubQuestionSchema.parse(subQuestion({ garbler: 802 })).garbler).toBe(
      802,
    );
  });

  it("拒絕缺少欄位、多餘欄位與壞掉的 rawdata", () => {
    expect(
      PinSubQuestionSchema.safeParse({ pin: 1394, rawdata: RAW_DATA }).success,
    ).toBe(false);
    expect(
      PinSubQuestionSchema.safeParse({ ...subQuestion(), secret: "1234" })
        .success,
    ).toBe(false);
    expect(
      PinSubQuestionSchema.safeParse(subQuestion({ rawdata: "abc" })).success,
    ).toBe(false);
    expect(
      PinSubQuestionSchema.safeParse(
        subQuestion({ rawdata: RAW_DATA.toLowerCase() }),
      ).success,
    ).toBe(false);
  });

  it("拒絕超出 uint32 或非整數的 pin 參數", () => {
    expect(
      PinSubQuestionSchema.safeParse(subQuestion({ pin: -1 })).success,
    ).toBe(false);
    expect(
      PinSubQuestionSchema.safeParse(subQuestion({ pin: 1.5 })).success,
    ).toBe(false);
    expect(
      PinSubQuestionSchema.safeParse(subQuestion({ pin: 0x1_0000_0000 }))
        .success,
    ).toBe(false);
  });
});

describe("EnrollmentRequestSchema", () => {
  it("接受身份代碼與子題陣列", () => {
    const request = {
      identityCode: "alice@example.test",
      subQuestions: [subQuestion(), subQuestion({ pin: 802 })],
    };
    expect(EnrollmentRequestSchema.parse(request)).toEqual(request);
  });

  it("拒絕空白身份代碼、多餘欄位與過多子題", () => {
    expect(
      EnrollmentRequestSchema.safeParse({
        identityCode: "alice smith",
        subQuestions: [subQuestion()],
      }).success,
    ).toBe(false);
    expect(
      EnrollmentRequestSchema.safeParse({
        identityCode: "alice",
        subQuestions: [subQuestion()],
        pin: "1234",
      }).success,
    ).toBe(false);

    const tooMany = Array.from(
      { length: MAX_SUB_QUESTIONS_PER_SUBJECT + 1 },
      (_, index) => subQuestion({ pin: index }),
    );
    expect(
      EnrollmentRequestSchema.safeParse({
        identityCode: "alice",
        subQuestions: tooMany,
      }).success,
    ).toBe(false);
  });
});

describe("模式 B 的挑戰契約", () => {
  it("挑戰題目只允許 position、pin、garbler", () => {
    const item = { position: 0, pin: 1394, garbler: null };
    expect(ChallengeItemSchema.parse(item)).toEqual(item);
    expect(
      ChallengeItemSchema.safeParse({ ...item, rawdata: RAW_DATA }).success,
    ).toBe(false);
    expect(
      ChallengeItemSchema.safeParse({ ...item, isOwn: true }).success,
    ).toBe(false);
  });

  it("回應只能是 position 與 rawdata，且不得超過挑戰題數上限", () => {
    const request = {
      responses: Array.from({ length: MAX_CHALLENGE_ITEMS }, (_, position) => ({
        position,
        rawdata: RAW_DATA,
      })),
    };
    expect(SubmitChallengeResponsesRequestSchema.parse(request)).toEqual(
      request,
    );
    expect(
      SubmitChallengeResponsesRequestSchema.safeParse({
        responses: request.responses.map((item, index) =>
          index === 0 ? { ...item, pin: 1394 } : item,
        ),
      }).success,
    ).toBe(false);

    const tooMany = Array.from(
      { length: MAX_CHALLENGE_ITEMS + 1 },
      (_, position) => ({ position, rawdata: RAW_DATA }),
    );
    expect(
      SubmitChallengeResponsesRequestSchema.safeParse({ responses: tooMany })
        .success,
    ).toBe(false);
    expect(
      SubmitChallengeResponsesRequestSchema.safeParse({
        responses: request.responses.slice(1),
      }).success,
    ).toBe(false);
  });

  it("挑戰回應只允許 4 題且時間戳為 UTC ISO 格式", () => {
    const response = {
      challengeId: "challenge-1",
      expiresAt: "2026-12-16T00:02:00.000Z",
      items: Array.from({ length: MAX_CHALLENGE_ITEMS }, (_, position) => ({
        position,
        pin: 1394 + position,
        garbler: null,
      })),
    };
    expect(CreateChallengeResponseSchema.parse(response)).toEqual(response);
    expect(
      CreateChallengeResponseSchema.safeParse({
        ...response,
        expiresAt: "2026-12-16T00:02:00Z",
      }).success,
    ).toBe(false);
  });

  it("追加子題封包不得包含原始 PIN 或額外欄位", () => {
    const request = { subQuestions: [subQuestion()] };
    expect(AppendSubQuestionsRequestSchema.parse(request)).toEqual(request);
    expect(
      AppendSubQuestionsRequestSchema.safeParse({
        ...request,
        pinCode: "1234",
      }).success,
    ).toBe(false);
  });
});
