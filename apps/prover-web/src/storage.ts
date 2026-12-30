// 只保存管理權杖與 subjectId（供擴充子題），永不保存 PIN。
export interface StoredCredential {
  subjectId: string;
  manageToken: string;
}

const PREFIX = "dezeta.manage.v1.";

export function saveCredential(identityCode: string, value: StoredCredential): void {
  try {
    window.localStorage.setItem(PREFIX + identityCode, JSON.stringify(value));
  } catch {
    // localStorage 不可用（例如隱私模式）時仍可完成註冊，只是之後要自行保存權杖。
  }
}

export function loadCredential(identityCode: string): StoredCredential | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + identityCode);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredCredential>;
    if (typeof parsed.subjectId === "string" && typeof parsed.manageToken === "string") {
      return { subjectId: parsed.subjectId, manageToken: parsed.manageToken };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearCredential(identityCode: string): void {
  try {
    window.localStorage.removeItem(PREFIX + identityCode);
  } catch {
    // 忽略
  }
}