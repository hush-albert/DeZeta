import type { PinSubQuestion } from "@dezeta/protocol";

// r 嚴格照專利字面：rawdata 的輸入只有原始 PIN 與規則參數 pin；不含裝置密鑰。
export const PIN_MIN_LENGTH = 4;
export const PIN_MAX_LENGTH = 6;
export const PIN_DEFAULT_ITERATIONS = 100_000;
export const PIN_MASTER_SALT = "dezeta/pin-master/v1";
export const PIN_ANSWER_DOMAIN = "dezeta/answer/v1";
export const RAW_DATA_BYTES = 20;
export const MAX_GENERATED_RULES = 256;

const PIN_PATTERN = new RegExp(`^\\d{${PIN_MIN_LENGTH},${PIN_MAX_LENGTH}}$`);
const MAX_UINT32 = 0xffff_ffff;

export interface PinRuleComputationOptions {
  iterations?: number;
}

export function validatePin(pin: string): void {
  if (typeof pin !== "string") {
    throw new TypeError("PIN 必須是字串");
  }
  if (!PIN_PATTERN.test(pin)) {
    throw new RangeError(
      `PIN 必須是 ${PIN_MIN_LENGTH}–${PIN_MAX_LENGTH} 位數字`,
    );
  }
}

export function assertPinRuleParameter(pinRule: number): void {
  if (
    typeof pinRule !== "number" ||
    !Number.isInteger(pinRule) ||
    pinRule < 0 ||
    pinRule > MAX_UINT32
  ) {
    throw new RangeError("pin 規則參數必須是 uint32 整數");
  }
}

function assertIterations(iterations: number): void {
  if (!Number.isInteger(iterations) || iterations < 1) {
    throw new RangeError("PBKDF2 iterations 必須是正整數");
  }
}

function normalizeOptions(
  options: PinRuleComputationOptions,
): Required<PinRuleComputationOptions> {
  return {
    iterations: options.iterations ?? PIN_DEFAULT_ITERATIONS,
  };
}

/**
 * 依規則參數挑選四種 v1 數位轉換家族之一。
 * 這裡只做可重現的數位排列／位移；單向性由後續的 PBKDF2 + HMAC 提供。
 */
export function transformPinDigits(pin: string, pinRule: number): string {
  validatePin(pin);
  assertPinRuleParameter(pinRule);

  const digits = [...pin];
  const rule = pinRule >>> 0;
  const family = rule % 4;

  switch (family) {
    case 0:
      return digits.reverse().join("");
    case 1: {
      const shift = rule % digits.length;
      return digits.slice(shift).concat(digits.slice(0, shift)).join("");
    }
    case 2: {
      const offset = (rule >>> 8) % 10;
      return digits
        .map((digit) => String((Number(digit) + offset) % 10))
        .join("");
    }
    case 3: {
      const evens = digits.filter((_, index) => index % 2 === 0);
      const odds = digits.filter((_, index) => index % 2 === 1);
      return ((rule >>> 8) & 1) === 1
        ? odds.concat(evens).join("")
        : evens.concat(odds).join("");
    }
    default:
      // family 已由 rule % 4 限定，正常不會到這裡；保留給 TypeScript 的窮盡檢查。
      throw new Error("unreachable rule family");
  }
}

/**
 * 以 PIN 推導本次輸入專用的 HMAC 主鑰；主鑰不離開證明端，也不寫入儲存。
 */
export async function createPinMasterKey(
  pin: string,
  iterations = PIN_DEFAULT_ITERATIONS,
): Promise<CryptoKey> {
  validatePin(pin);
  assertIterations(iterations);

  const encoder = new TextEncoder();
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    "raw",
    encoder.encode(pin),
    "PBKDF2",
    false,
    ["deriveKey"],
  );

  return globalThis.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: encoder.encode(PIN_MASTER_SALT),
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "HMAC", hash: "SHA-256", length: 256 },
    false,
    ["sign"],
  );
}

async function computeRawDataWithKey(
  masterKey: CryptoKey,
  pin: string,
  pinRule: number,
): Promise<string> {
  const transformed = transformPinDigits(pin, pinRule);
  const message = `${PIN_ANSWER_DOMAIN}|${pinRule >>> 0}|${transformed}`;
  const signature = await globalThis.crypto.subtle.sign(
    "HMAC",
    masterKey,
    new TextEncoder().encode(message),
  );

  return Array.from(new Uint8Array(signature).slice(0, RAW_DATA_BYTES))
    .map((byte) => byte.toString(16).padStart(2, "0").toUpperCase())
    .join("");
}

export async function computeRawData(
  pin: string,
  pinRule: number,
  options: PinRuleComputationOptions = {},
): Promise<string> {
  validatePin(pin);
  assertPinRuleParameter(pinRule);
  const { iterations } = normalizeOptions(options);
  const masterKey = await createPinMasterKey(pin, iterations);
  return computeRawDataWithKey(masterKey, pin, pinRule);
}

/**
 * 同一次 PIN 輸入只推導一次主鑰，再對多個規則參數計算子題。
 */
export async function computeSubQuestions(
  pin: string,
  pinRules: readonly number[],
  options: PinRuleComputationOptions = {},
): Promise<PinSubQuestion[]> {
  validatePin(pin);
  if (pinRules.length === 0) {
    throw new RangeError("至少要有一個規則參數");
  }

  const seen = new Set<number>();
  for (const pinRule of pinRules) {
    assertPinRuleParameter(pinRule);
    if (seen.has(pinRule)) {
      throw new RangeError("規則參數不可重複");
    }
    seen.add(pinRule);
  }

  const { iterations } = normalizeOptions(options);
  const masterKey = await createPinMasterKey(pin, iterations);
  const subQuestions: PinSubQuestion[] = [];

  for (const pinRule of pinRules) {
    subQuestions.push({
      pin: pinRule,
      // MVP 第一階段不啟用混淆；欄位保留以維持封包相容。
      garbler: null,
      rawdata: await computeRawDataWithKey(masterKey, pin, pinRule),
    });
  }

  return subQuestions;
}

export function generatePinRuleParameters(count: number): number[] {
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > MAX_GENERATED_RULES
  ) {
    throw new RangeError(
      `規則參數數量必須介於 1 與 ${MAX_GENERATED_RULES} 之間`,
    );
  }

  const rules: number[] = [];
  const seen = new Set<number>();
  while (rules.length < count) {
    const buffer = new Uint32Array(Math.max(8, (count - rules.length) * 2));
    globalThis.crypto.getRandomValues(buffer);
    for (const rule of buffer) {
      if (!seen.has(rule)) {
        seen.add(rule);
        rules.push(rule);
        if (rules.length === count) break;
      }
    }
  }
  return rules;
}
