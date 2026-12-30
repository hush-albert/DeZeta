import type {
  AppendSubQuestionsRequest,
  ChallengeItem,
  CreateChallengeRequest,
  EnrollmentRequest,
  PinSubQuestion,
  SubmitChallengeResponsesRequest,
} from "@dezeta/protocol";

// 核實端 API（與 prover-web 同 origin）。請求 body 只有變異資料／規則參數，永遠不會有 PIN。
export const API_BASE = "/api/v1";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

interface ErrorEnvelope {
  error?: { code?: unknown; message?: unknown };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(API_BASE + path, init);
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "無法連線到核實端，請確認網路後再試。");
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const envelope = payload as ErrorEnvelope | null;
    const code =
      typeof envelope?.error?.code === "string"
        ? envelope.error.code
        : "HTTP_" + String(response.status);
    const message =
      typeof envelope?.error?.message === "string"
        ? envelope.error.message
        : "核實端回傳錯誤（HTTP " + String(response.status) + "）";
    throw new ApiError(response.status, code, message);
  }
  return payload as T;
}

function postJson<T>(path: string, body: unknown, token?: string): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  return request<T>(path, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

export interface EnrollmentResult {
  subjectId: string;
  manageToken: string;
}

export interface ChallengeResult {
  challengeId: string;
  expiresAt: string;
  items: ChallengeItem[];
}

export interface VerifyResult {
  passed: boolean;
}

export interface AppendResult {
  storedCount: number;
}

export function createEnrollment(
  identityCode: string,
  subQuestions: PinSubQuestion[],
): Promise<EnrollmentResult> {
  const body: EnrollmentRequest = { identityCode, subQuestions };
  return postJson<EnrollmentResult>("/enrollments", body);
}

export function createChallenge(identityCode: string): Promise<ChallengeResult> {
  const body: CreateChallengeRequest = { identityCode };
  return postJson<ChallengeResult>("/challenges", body);
}

export function submitChallengeResponses(
  challengeId: string,
  responses: SubmitChallengeResponsesRequest["responses"],
): Promise<VerifyResult> {
  const body: SubmitChallengeResponsesRequest = { responses };
  return postJson<VerifyResult>(
    "/challenges/" + encodeURIComponent(challengeId) + "/responses",
    body,
  );
}

export function appendSubQuestions(
  subjectId: string,
  manageToken: string,
  subQuestions: PinSubQuestion[],
): Promise<AppendResult> {
  const body: AppendSubQuestionsRequest = { subQuestions };
  return postJson<AppendResult>(
    "/subjects/" + encodeURIComponent(subjectId) + "/sub-questions",
    body,
    manageToken,
  );
}