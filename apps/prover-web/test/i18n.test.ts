import { describe, expect, it } from "vitest";

import { LANGS, fill, getMessages } from "../src/i18n";

describe("prover-web 四語字典", () => {
  it("四語的頂層鍵與 apiErrors 鍵完全一致且非空", () => {
    const base = getMessages("zh-TW");
    const baseKeys = Object.keys(base).sort();
    const baseApiKeys = Object.keys(base.apiErrors).sort();
    for (const { id } of LANGS) {
      const messages = getMessages(id);
      expect(Object.keys(messages).sort()).toEqual(baseKeys);
      expect(Object.keys(messages.apiErrors).sort()).toEqual(baseApiKeys);
      for (const value of Object.values(messages)) {
        if (typeof value === "string") expect(value.length).toBeGreaterThan(0);
      }
      for (const value of Object.values(messages.apiErrors)) {
        expect(value.length).toBeGreaterThan(0);
      }
    }
  });

  it("fill 會取代佔位符", () => {
    expect(fill("已建立 {n} 題", { n: 32 })).toBe("已建立 32 題");
    expect(fill("沒有的 {x}", {})).toBe("沒有的 {x}");
  });
});