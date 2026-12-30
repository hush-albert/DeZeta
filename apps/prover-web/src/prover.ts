import type {
  ChallengeItem,
  ChallengeResponseItem,
  PinSubQuestion,
} from "@dezeta/protocol";
import {
  computeRawData,
  computeSubQuestions,
  generatePinRuleParameters,
} from "@dezeta/variant-core";

// 證明端純邏輯：PIN 只在呼叫端記憶體中出現，這裡不保存、不輸出 PIN。
export const INITIAL_SUB_QUESTION_COUNT = 32;
export const APPEND_SUB_QUESTION_COUNT = 32;
export const PIN_PATTERN = /^[0-9]{4,6}$/;
export const IDENTITY_CODE_PATTERN = /^\S{1,128}$/;

export function validatePin(pin: string): string | null {
  return PIN_PATTERN.test(pin) ? null : "invalid_pin";
}

export function validateIdentityCode(identityCode: string): string | null {
  return IDENTITY_CODE_PATTERN.test(identityCode)
    ? null
    : "invalid_identity";
}

export async function buildSubQuestions(
  pin: string,
  count = INITIAL_SUB_QUESTION_COUNT,
): Promise<PinSubQuestion[]> {
  const pinRules = generatePinRuleParameters(count);
  return computeSubQuestions(pin, pinRules);
}

export async function buildChallengeResponses(
  pin: string,
  items: readonly ChallengeItem[],
): Promise<ChallengeResponseItem[]> {
  if (items.length === 0) return [];

  const rules = items.map((item) => item.pin);
  const rawdatas: string[] = [];

  if (new Set(rules).size === rules.length) {
    // 正常情況規則參數互不相同：推導一次主鑰，再算 4 題。
    const subQuestions = await computeSubQuestions(pin, rules);
    for (const subQuestion of subQuestions) rawdatas.push(subQuestion.rawdata);
  } else {
    // 契約上不應出現重複規則參數；保險起見逐題計算，仍維持相同輸出。
    for (const rule of rules) rawdatas.push(await computeRawData(pin, rule));
  }

  return items.map((item, index) => {
    const rawdata = rawdatas[index];
    if (rawdata === undefined) throw new Error("rawdata 計算結果缺失");
    return { position: item.position, rawdata };
  });
}