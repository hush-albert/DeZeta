import { z } from "zod";

// 第一階段 MVP 的封包與 API 契約；欄位名稱對齊規格書 FIG. 8B／FIG. 8D。
export const PIN_RULE_VERSION = 1 as const;
export const RAW_DATA_HEX_LENGTH = 40;
export const MAX_SUB_QUESTIONS_PER_SUBJECT = 256;
export const MAX_CHALLENGE_ITEMS = 4;
export const DEFAULT_INITIAL_SUB_QUESTION_COUNT = 32;
export const DEFAULT_CHALLENGE_OWN_COUNT = 4;
export const DEFAULT_CHALLENGE_DECOY_COUNT = 0;
export const RAW_DATA_PATTERN = /^[0-9A-F]{40}$/;
export const ISO_TIMESTAMP_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export const UInt32Schema = z.number().int().min(0).max(0xffff_ffff);

// 封包中的 pin 是 PIN 轉換規則參數，不是使用者輸入的原始 PIN。
export const PinRuleParameterSchema = UInt32Schema;
export const GarblerParameterSchema = UInt32Schema.nullable();
export const RawDataSchema = z
  .string()
  .regex(RAW_DATA_PATTERN, "rawdata 必須是 40 個大寫十六進位字元");
export const IdentityCodeSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^\S+$/, "身份代碼不得包含空白");
export const IsoTimestampSchema = z
  .string()
  .regex(ISO_TIMESTAMP_PATTERN, "時間必須是 UTC ISO 8601 格式");

export const PinSubQuestionSchema = z.strictObject({
  pin: PinRuleParameterSchema,
  garbler: GarblerParameterSchema,
  rawdata: RawDataSchema,
});

export type PinSubQuestion = z.infer<typeof PinSubQuestionSchema>;

export const EnrollmentRequestSchema = z.strictObject({
  identityCode: IdentityCodeSchema,
  subQuestions: z
    .array(PinSubQuestionSchema)
    .min(1)
    .max(MAX_SUB_QUESTIONS_PER_SUBJECT),
});

export type EnrollmentRequest = z.infer<typeof EnrollmentRequestSchema>;

export const EnrollmentResponseSchema = z.strictObject({
  subjectId: z.string().min(1),
  manageToken: z.string().min(1),
});

export type EnrollmentResponse = z.infer<typeof EnrollmentResponseSchema>;

export const AppendSubQuestionsRequestSchema = z.strictObject({
  subQuestions: z
    .array(PinSubQuestionSchema)
    .min(1)
    .max(MAX_SUB_QUESTIONS_PER_SUBJECT),
});

export type AppendSubQuestionsRequest = z.infer<
  typeof AppendSubQuestionsRequestSchema
>;

export const AppendSubQuestionsResponseSchema = z.strictObject({
  storedCount: z.number().int().min(1),
});

export type AppendSubQuestionsResponse = z.infer<
  typeof AppendSubQuestionsResponseSchema
>;

// 模式 B 的挑戰只送變異資料，不送 rawdata 或子題歸屬資訊。
export const ChallengeItemSchema = z.strictObject({
  position: z.number().int().min(0).max(MAX_CHALLENGE_ITEMS - 1),
  pin: PinRuleParameterSchema,
  garbler: GarblerParameterSchema,
});

export type ChallengeItem = z.infer<typeof ChallengeItemSchema>;

export const ChallengeResponseItemSchema = z.strictObject({
  position: z.number().int().min(0).max(MAX_CHALLENGE_ITEMS - 1),
  rawdata: RawDataSchema,
});

export type ChallengeResponseItem = z.infer<typeof ChallengeResponseItemSchema>;

export const SubmitChallengeResponsesRequestSchema = z.strictObject({
  responses: z
    .array(ChallengeResponseItemSchema)
    .length(MAX_CHALLENGE_ITEMS),
});

export type SubmitChallengeResponsesRequest = z.infer<
  typeof SubmitChallengeResponsesRequestSchema
>;

export const CreateChallengeRequestSchema = z.strictObject({
  identityCode: IdentityCodeSchema,
});

export type CreateChallengeRequest = z.infer<
  typeof CreateChallengeRequestSchema
>;

export const CreateChallengeResponseSchema = z.strictObject({
  challengeId: z.string().min(1),
  expiresAt: IsoTimestampSchema,
  items: z.array(ChallengeItemSchema).length(MAX_CHALLENGE_ITEMS),
});

export type CreateChallengeResponse = z.infer<
  typeof CreateChallengeResponseSchema
>;

export const SubmitChallengeResponsesResponseSchema = z.strictObject({
  passed: z.boolean(),
});

export type SubmitChallengeResponsesResponse = z.infer<
  typeof SubmitChallengeResponsesResponseSchema
>;

export const ErrorCodeSchema = z.enum([
  "INVALID_PACKET",
  "SUBJECT_EXISTS",
  "UNKNOWN_SUBJECT",
  "UNKNOWN_CHALLENGE",
  "INSUFFICIENT_SUB_QUESTIONS",
  "CHALLENGE_EXPIRED",
  "CHALLENGE_CONSUMED",
  "RATE_LIMITED",
  "AUTH_FAILED",
  "INTERNAL_ERROR",
]);

export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const ApiErrorSchema = z.strictObject({
  error: z.strictObject({
    code: ErrorCodeSchema,
    message: z.string(),
  }),
});

export type ApiError = z.infer<typeof ApiErrorSchema>;
