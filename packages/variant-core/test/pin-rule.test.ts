import { describe, expect, it } from "vitest";

import {
  computeRawData,
  computeSubQuestions,
  generatePinRuleParameters,
  transformPinDigits,
  validatePin,
} from "../src/index.ts";

const TEST_OPTIONS = { iterations: 1_000 };

describe("PIN 與規則參數驗證", () => {
  it("只接受 4–6 位數字 PIN", () => {
    for (const pin of ["1234", "0000", "123456"]) {
      expect(() => validatePin(pin)).not.toThrow();
    }
    for (const pin of ["", "123", "1234567", "12a4", " 1234", "1234 "]) {
      expect(() => validatePin(pin)).toThrow();
    }
  });
});

describe("PIN 規則 v1 的數位轉換", () => {
  it("依 pin % 4 選擇四種轉換家族", () => {
    expect(transformPinDigits("123456", 0)).toBe("654321");
    expect(transformPinDigits("123456", 1)).toBe("234561");
    expect(transformPinDigits("123456", 2 + (3 << 8))).toBe("456789");
    expect(transformPinDigits("123456", 3 + (1 << 8))).toBe("246135");
  });
});

describe("rawdata 計算", () => {
  it("同一 PIN 與規則參數產生固定結果，且結果跨獨立計算相同", async () => {
    const first = await computeRawData("1234", 1394, TEST_OPTIONS);
    const second = await computeRawData("1234", 1394, TEST_OPTIONS);
    expect(first).toBe(second);
    expect(first).toMatch(/^[0-9A-F]{40}$/);
  });

  it("同一 PIN 在不同規則參數下產生互異的 rawdata", async () => {
    const results = await Promise.all(
      [1394, 802, 256, 0].map((rule) =>
        computeRawData("1234", rule, TEST_OPTIONS),
      ),
    );
    expect(new Set(results).size).toBe(results.length);
  });

  it("不同 PIN 產生不同 rawdata，並保留前導零", async () => {
    const base = await computeRawData("1234", 1394, TEST_OPTIONS);
    expect(await computeRawData("1235", 1394, TEST_OPTIONS)).not.toBe(base);
    expect(await computeRawData("0123", 1394, TEST_OPTIONS)).not.toBe(
      await computeRawData("1230", 1394, TEST_OPTIONS),
    );
  });

  it("一次輸入 PIN 可計算多筆不重複的子題", async () => {
    const pinRules = [1394, 802, 256];
    const subQuestions = await computeSubQuestions(
      "1234",
      pinRules,
      TEST_OPTIONS,
    );
    expect(subQuestions.map((item) => item.pin)).toEqual(pinRules);
    expect(subQuestions.every((item) => item.garbler === null)).toBe(true);
    expect(subQuestions.map((item) => item.rawdata)).toEqual(
      await Promise.all(
        pinRules.map((rule) => computeRawData("1234", rule, TEST_OPTIONS)),
      ),
    );
  });

  it("與獨立參考實作（Python PBKDF2/HMAC）的 golden values 相符", async () => {
    const cases = [
      [1394, "B5AD98D21B2ABD75A5E8C547417E0868146CB503"],
      [802, "493090AC9D5B2FA87D94803B97D0974F8C590085"],
      [256, "01CB7F6BBD1C17E78B55CAC4E85FCF8EFCFEEB17"],
      [0, "61BE89023E3CABEB2663C4DCB0AAC72C4CA5E8E9"],
    ] as const;

    for (const [rule, expected] of cases) {
      await expect(
        computeRawData("1234", rule, TEST_OPTIONS),
      ).resolves.toBe(expected);
    }
    await expect(
      computeRawData("0123", 1394, TEST_OPTIONS),
    ).resolves.toBe("B813C0407E030818421D3D7DE323DA0D93714707");
  });

  it("拒絕重複或空的規則參數清單", async () => {
    await expect(
      computeSubQuestions("1234", [], TEST_OPTIONS),
    ).rejects.toThrow();
    await expect(
      computeSubQuestions("1234", [1, 1], TEST_OPTIONS),
    ).rejects.toThrow();
  });
});

describe("規則參數產生器", () => {
  it("產生指定數量且不重複的 uint32 規則參數", () => {
    const rules = generatePinRuleParameters(64);
    expect(rules).toHaveLength(64);
    expect(new Set(rules).size).toBe(64);
    expect(
      rules.every(
        (rule) => Number.isInteger(rule) && rule >= 0 && rule <= 0xffff_ffff,
      ),
    ).toBe(true);
    expect(() => generatePinRuleParameters(0)).toThrow();
    expect(() => generatePinRuleParameters(257)).toThrow();
  });
});
