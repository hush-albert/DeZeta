import { describe, expect, it } from "vitest";
import { computeRawData } from "@dezeta/variant-core";

import {
  buildChallengeResponses,
  buildSubQuestions,
  validateIdentityCode,
  validatePin,
} from "../src/prover";

const PIN = "482913";

describe("prover-web 純邏輯", () => {
  it("驗證 PIN 與身份代碼", () => {
    expect(validatePin("482913")).toBeNull();
    expect(validatePin("1234")).toBeNull();
    expect(validatePin("123")).not.toBeNull();
    expect(validatePin("abcdef")).not.toBeNull();
    expect(validateIdentityCode("alice")).toBeNull();
    expect(validateIdentityCode("did:zeta:demo:1")).toBeNull();
    expect(validateIdentityCode("has space")).not.toBeNull();
    expect(validateIdentityCode("")).not.toBeNull();
  }, 30000);

  it("建立 32 題唯一規則參數且 rawdata 為 40 位大寫十六進位", async () => {
    const subQuestions = await buildSubQuestions(PIN, 32);
    expect(subQuestions).toHaveLength(32);
    expect(new Set(subQuestions.map((q) => q.pin)).size).toBe(32);
    for (const q of subQuestions) {
      expect(q.garbler).toBeNull();
      expect(q.rawdata).toMatch(/^[0-9A-F]{40}$/);
    }
  }, 30000);

  it("把挑戰題目轉成與 variant-core 一致的 responses", async () => {
    const items = [
      { position: 0, pin: 11, garbler: null },
      { position: 1, pin: 22, garbler: null },
      { position: 2, pin: 33, garbler: null },
      { position: 3, pin: 44, garbler: null },
    ];
    const responses = await buildChallengeResponses(PIN, items);
    expect(responses).toHaveLength(4);
    for (const item of items) {
      const response = responses.find((r) => r.position === item.position);
      expect(response?.rawdata).toBe(await computeRawData(PIN, item.pin));
    }
  }, 30000);

  it("重複規則參數也能逐題計算", async () => {
    const items = [
      { position: 0, pin: 7, garbler: null },
      { position: 1, pin: 7, garbler: null },
    ];
    const responses = await buildChallengeResponses(PIN, items);
    const expected = await computeRawData(PIN, 7);
    expect(responses.map((r) => r.rawdata)).toEqual([expected, expected]);
  }, 30000);
});