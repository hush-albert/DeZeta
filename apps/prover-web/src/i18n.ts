export type Lang = "zh-TW" | "zh-CN" | "ja" | "en";

export const LANGS: ReadonlyArray<{ id: Lang; label: string }> = [
  { id: "zh-TW", label: "繁中" },
  { id: "zh-CN", label: "简中" },
  { id: "ja", label: "日本語" },
  { id: "en", label: "EN" },
];

const LANG_STORAGE_KEY = "dezeta.lang.v1";

export function loadLang(): Lang {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === "zh-TW" || saved === "zh-CN" || saved === "ja" || saved === "en") return saved;
  } catch {
    // localStorage 不可用時用預設語系
  }
  return "zh-TW";
}

export function saveLang(lang: Lang): void {
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // 忽略
  }
}

export const HTML_LANG: Record<Lang, string> = {
  "zh-TW": "zh-Hant-TW",
  "zh-CN": "zh-Hans-CN",
  ja: "ja",
  en: "en",
};

export const DATE_LOCALE: Record<Lang, string> = {
  "zh-TW": "zh-TW",
  "zh-CN": "zh-CN",
  ja: "ja-JP",
  en: "en-US",
};

export interface Messages {
  pageTitle: string;
  navTech: string;
  eyebrow: string;
  lede: string;
  modeLabel: string;
  tabs: { verify: string; enroll: string; append: string };
  identityLabel: string;
  identityPlaceholder: string;
  pinLabel: string;
  pinPlaceholder: string;
  subjectIdLabel: string;
  subjectIdPlaceholder: string;
  subjectIdHintStored: string;
  subjectIdHintMissing: string;
  tokenLabel: string;
  submit: { enroll: string; verify: string; append: string };
  busy: string;
  clearCredential: string;
  clearedNotice: string;
  invalidIdentity: string;
  invalidPin: string;
  missingSubjectId: string;
  missingToken: string;
  enrollSuccess: string;
  verifyPassed: string;
  verifyFailed: string;
  appendSuccess: string;
  networkError: string;
  unknownError: string;
  httpError: string;
  apiErrorFallback: string;
  apiErrors: Record<string, string>;
  enrollResultTitle: string;
  enrollResultNote: string;
  challengeTitle: string;
  validUntil: string;
  challengeSummary: string;
  verdictPass: string;
  verdictFail: string;
  appendResultTitle: string;
  appendResultBody: string;
  footer1: string;
  footer2: string;
  langSwitcherLabel: string;
}

export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => {
    const value = vars[key];
    return value === undefined ? whole : String(value);
  });
}

const ZH_TW: Messages = {
  pageTitle: "DeZeta 身分核實",
  navTech: "技術說明",
  eyebrow: "US PATENT 12,463,816 B2 · ZERO-SECRET IDENTITY",
  lede: "輸入身份代碼與 PIN，在瀏覽器本機計算變異子題，向核實端取得挑戰並回傳待比對答案。原始 PIN 不會被送出，也不會寫入瀏覽器儲存；重新整理頁面即清除。",
  modeLabel: "操作模式",
  tabs: { verify: "核實身分", enroll: "首次註冊", append: "擴充子題" },
  identityLabel: "身份代碼",
  identityPlaceholder: "例如 alice 或 did:zeta:demo:...",
  pinLabel: "PIN（4–6 位數字）",
  pinPlaceholder: "只在本機記憶體中使用",
  subjectIdLabel: "subjectId（註冊結果的 UUID；可自行貼上）",
  subjectIdPlaceholder: "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  subjectIdHintStored: "此身份代碼有本機保存的註冊紀錄；已自動帶入。",
  subjectIdHintMissing:
    "此瀏覽器沒有此身份代碼的註冊紀錄；請貼上註冊時拿到的 subjectId 與 manageToken（核實端無法再查回）。",
  tokenLabel: "管理權杖 manageToken（註冊時只顯示一次）",
  submit: { enroll: "註冊並建立 {n} 題子題", verify: "發起挑戰並核實", append: "追加 {n} 題子題" },
  busy: "計算中…",
  clearCredential: "清除本機權杖",
  clearedNotice: "已清除此瀏覽器的 subjectId 與管理權杖（不含 PIN）。",
  invalidIdentity: "身份代碼需為 1–128 個非空白字元。",
  invalidPin: "PIN 必須是 4–6 位數字。",
  missingSubjectId: "找不到 subjectId：請輸入註冊結果顯示的 subjectId（或在同一瀏覽器完成註冊）。",
  missingToken: "找不到 manageToken：請貼上註冊時只顯示一次的管理權杖。",
  enrollSuccess: "註冊成功，已建立 {n} 題變異子題；PIN 沒有離開瀏覽器。",
  verifyPassed: "核實通過：4 題全部正確。",
  verifyFailed: "核實未通過：本次回應已失效，請重新發起挑戰。",
  appendSuccess: "已追加 {n} 題變異子題。",
  networkError: "無法連線到核實端，請確認網路後再試。",
  unknownError: "發生未知錯誤。",
  httpError: "核實端回傳錯誤（HTTP {status}）",
  apiErrorFallback: "核實端回傳錯誤（{code}）",
  apiErrors: {
    INVALID_PACKET: "封包格式不正確。",
    SUBJECT_EXISTS: "此身份代碼已註冊，請直接核實或使用其他身份代碼。",
    UNKNOWN_SUBJECT: "找不到此身份代碼，請先註冊。",
    UNKNOWN_CHALLENGE: "找不到此挑戰，請重新發起。",
    INSUFFICIENT_SUB_QUESTIONS: "子題數量不足，請先擴充子題。",
    CHALLENGE_EXPIRED: "挑戰已過期，請重新發起。",
    CHALLENGE_CONSUMED: "挑戰已使用過，請重新發起。",
    RATE_LIMITED: "嘗試次數過多或請求太頻繁，請稍後再試。",
    AUTH_FAILED: "管理權杖不正確。",
    INTERNAL_ERROR: "核實端發生錯誤，請稍後再試。",
  },
  enrollResultTitle: "註冊結果",
  enrollResultNote:
    "manageToken 只會回傳這一次，已存於此瀏覽器的 localStorage（不含 PIN），供「擴充子題」使用；請勿公開。若換了瀏覽器或清除資料，需自行保存 subjectId 與 manageToken 才能擴充子題。",
  challengeTitle: "本次挑戰",
  validUntil: "有效期至：{time}（120 秒）",
  challengeSummary: "題目：{n} 題（回應只含位置與規則參數，不含 rawdata）",
  verdictPass: "✔ 核實通過",
  verdictFail: "✘ 核實未通過",
  appendResultTitle: "擴充結果",
  appendResultBody: "核實端已儲存 {n} 題新子題。",
  footer1:
    "DeZeta 第一階段 MVP（模式 B · 4 題本人子題 · 精確全對）。rawdata 只由 PIN 與規則參數決定；PIN 熵值低，資料庫外洩時可被離線枚舉，這是已知限制。",
  footer2: "此為技術 demo，不是正式身分核實服務。",
  langSwitcherLabel: "語言切換",
};

const ZH_CN: Messages = {
  pageTitle: "DeZeta 身份核验",
  navTech: "技术说明",
  eyebrow: "US PATENT 12,463,816 B2 · ZERO-SECRET IDENTITY",
  lede: "输入身份代码和 PIN，在浏览器本地计算变异子题，向核验端获取挑战并回传待比对答案。原始 PIN 不会被发送，也不会写入浏览器存储；刷新页面即清除。",
  modeLabel: "操作模式",
  tabs: { verify: "核验身份", enroll: "首次注册", append: "扩充子题" },
  identityLabel: "身份代码",
  identityPlaceholder: "例如 alice 或 did:zeta:demo:...",
  pinLabel: "PIN（4–6 位数字）",
  pinPlaceholder: "仅在本机内存中使用",
  subjectIdLabel: "subjectId（注册结果中的 UUID；可手动粘贴）",
  subjectIdPlaceholder: "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  subjectIdHintStored: "此身份代码在本机有注册记录，已自动填入。",
  subjectIdHintMissing:
    "此浏览器没有该身份代码的注册记录；请粘贴注册时拿到的 subjectId 和 manageToken（核验端无法再查回）。",
  tokenLabel: "管理令牌 manageToken（注册时仅显示一次）",
  submit: { enroll: "注册并建立 {n} 道子题", verify: "发起挑战并核验", append: "追加 {n} 道子题" },
  busy: "计算中…",
  clearCredential: "清除本机令牌",
  clearedNotice: "已清除本浏览器的 subjectId 和管理令牌（不含 PIN）。",
  invalidIdentity: "身份代码必须为 1–128 个非空白字符。",
  invalidPin: "PIN 必须是 4–6 位数字。",
  missingSubjectId: "找不到 subjectId：请输入注册结果中显示的 subjectId（或在同一浏览器完成注册）。",
  missingToken: "找不到 manageToken：请粘贴注册时仅显示一次的管理令牌。",
  enrollSuccess: "注册成功，已建立 {n} 道变异子题；PIN 没有离开浏览器。",
  verifyPassed: "核验通过：4 道题全部正确。",
  verifyFailed: "核验未通过：本次响应已失效，请重新发起挑战。",
  appendSuccess: "已追加 {n} 道变异子题。",
  networkError: "无法连接核验端，请确认网络后重试。",
  unknownError: "发生未知错误。",
  httpError: "核验端返回错误（HTTP {status}）",
  apiErrorFallback: "核验端返回错误（{code}）",
  apiErrors: {
    INVALID_PACKET: "数据包格式不正确。",
    SUBJECT_EXISTS: "该身份代码已注册，请直接核验或换用其他身份代码。",
    UNKNOWN_SUBJECT: "找不到该身份代码，请先注册。",
    UNKNOWN_CHALLENGE: "找不到该挑战，请重新发起。",
    INSUFFICIENT_SUB_QUESTIONS: "子题数量不足，请先扩充子题。",
    CHALLENGE_EXPIRED: "挑战已过期，请重新发起。",
    CHALLENGE_CONSUMED: "挑战已使用过，请重新发起。",
    RATE_LIMITED: "尝试次数过多或请求过于频繁，请稍后再试。",
    AUTH_FAILED: "管理令牌不正确。",
    INTERNAL_ERROR: "核验端发生错误，请稍后再试。",
  },
  enrollResultTitle: "注册结果",
  enrollResultNote:
    "manageToken 只会返回这一次，已保存在此浏览器的 localStorage（不含 PIN），供「扩充子题」使用；请勿公开。如果更换浏览器或清除数据，需要自行保存 subjectId 和 manageToken 才能扩充子题。",
  challengeTitle: "本次挑战",
  validUntil: "有效期至：{time}（120 秒）",
  challengeSummary: "题目：{n} 道（响应只包含位置与规则参数，不含 rawdata）",
  verdictPass: "✔ 核验通过",
  verdictFail: "✘ 核验未通过",
  appendResultTitle: "扩充结果",
  appendResultBody: "核验端已存储 {n} 道新子题。",
  footer1:
    "DeZeta 第一阶段 MVP（模式 B · 4 道本人子题 · 精确全对）。rawdata 只由 PIN 和规则参数决定；PIN 熵值较低，数据库泄露时可能被离线枚举，这是已知限制。",
  footer2: "这是技术演示，不是正式的身份核验服务。",
  langSwitcherLabel: "语言切换",
};

const JA: Messages = {
  pageTitle: "DeZeta 本人認証",
  navTech: "技術説明",
  eyebrow: "US PATENT 12,463,816 B2 · ZERO-SECRET IDENTITY",
  lede: "ID コードと PIN を入力すると、ブラウザ内で変異サブ問題を計算し、検証側からチャレンジを取得して照合待ちの回答を返します。元の PIN は送信されず、ブラウザのストレージにも保存されません。ページを再読み込みすると消去されます。",
  modeLabel: "操作モード",
  tabs: { verify: "本人認証", enroll: "初回登録", append: "サブ問題を追加" },
  identityLabel: "ID コード",
  identityPlaceholder: "例: alice または did:zeta:demo:...",
  pinLabel: "PIN（4〜6 桁の数字）",
  pinPlaceholder: "ブラウザのメモリ内でのみ使用",
  subjectIdLabel: "subjectId（登録結果の UUID、貼り付け可）",
  subjectIdPlaceholder: "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  subjectIdHintStored: "この ID コードにはこの端末に保存された登録記録があり、自動入力しました。",
  subjectIdHintMissing:
    "このブラウザにはこの ID コードの登録記録がありません。登録時に受け取った subjectId と manageToken を貼り付けてください（検証側から再取得はできません）。",
  tokenLabel: "管理トークン manageToken（登録時に一度だけ表示）",
  submit: { enroll: "登録して {n} 問のサブ問題を作成", verify: "チャレンジを発行して認証", append: "{n} 問のサブ問題を追加" },
  busy: "計算中…",
  clearCredential: "この端末のトークンを消去",
  clearedNotice: "このブラウザの subjectId と管理トークンを消去しました（PIN は含みません）。",
  invalidIdentity: "ID コードは空白を含まない 1〜128 文字にしてください。",
  invalidPin: "PIN は 4〜6 桁の数字にしてください。",
  missingSubjectId:
    "subjectId が見つかりません。登録結果に表示された subjectId を入力するか、同じブラウザで登録を完了してください。",
  missingToken: "manageToken が見つかりません。登録時に一度だけ表示される管理トークンを貼り付けてください。",
  enrollSuccess: "登録が完了し、{n} 問の変異サブ問題を作成しました。PIN はブラウザから送出されていません。",
  verifyPassed: "認証成功：4 問すべて正解です。",
  verifyFailed: "認証失敗：今回の回答は無効になりました。もう一度チャレンジを発行してください。",
  appendSuccess: "{n} 問の変異サブ問題を追加しました。",
  networkError: "検証側に接続できません。ネットワークを確認して再試行してください。",
  unknownError: "不明なエラーが発生しました。",
  httpError: "検証側がエラーを返しました（HTTP {status}）",
  apiErrorFallback: "検証側がエラーを返しました（{code}）",
  apiErrors: {
    INVALID_PACKET: "パケット形式が正しくありません。",
    SUBJECT_EXISTS: "この ID コードは登録済みです。認証するか別の ID コードを使用してください。",
    UNKNOWN_SUBJECT: "ID コードが見つかりません。先に登録してください。",
    UNKNOWN_CHALLENGE: "チャレンジが見つかりません。もう一度発行してください。",
    INSUFFICIENT_SUB_QUESTIONS: "サブ問題が不足しています。先に追加してください。",
    CHALLENGE_EXPIRED: "チャレンジの有効期限が切れました。もう一度発行してください。",
    CHALLENGE_CONSUMED: "このチャレンジは使用済みです。もう一度発行してください。",
    RATE_LIMITED: "試行回数が多すぎるかリクエストが頻繁すぎます。しばらくしてから再試行してください。",
    AUTH_FAILED: "管理トークンが正しくありません。",
    INTERNAL_ERROR: "検証側でエラーが発生しました。しばらくしてから再試行してください。",
  },
  enrollResultTitle: "登録結果",
  enrollResultNote:
    "manageToken は今回だけ返され、このブラウザの localStorage に保存されています（PIN は含みません）。「サブ問題を追加」で使用します。公開しないでください。ブラウザを変更したりデータを消去した場合は、subjectId と manageToken を自身で保存しておく必要があります。",
  challengeTitle: "今回のチャレンジ",
  validUntil: "有効期限：{time}（120 秒）",
  challengeSummary: "問題数：{n} 問（回答には位置とルールパラメータのみが含まれ、rawdata は含まれません）",
  verdictPass: "✔ 認証成功",
  verdictFail: "✘ 認証失敗",
  appendResultTitle: "追加結果",
  appendResultBody: "検証側に {n} 問の新しいサブ問題を保存しました。",
  footer1:
    "DeZeta 第 1 段階 MVP（モード B・本人のサブ問題 4 問・完全一致）。rawdata は PIN とルールパラメータだけで決まります。PIN は低エントロピーであり、データベースが漏洩するとオフラインで列挙される可能性があります。これは既知の制限です。",
  footer2: "これは技術デモであり、正式な本人認証サービスではありません。",
  langSwitcherLabel: "言語切替",
};

const EN: Messages = {
  pageTitle: "DeZeta Identity Verification",
  navTech: "Technical Overview",
  eyebrow: "US PATENT 12,463,816 B2 · ZERO-SECRET IDENTITY",
  lede: "Enter your identity code and PIN. Your browser derives the variant sub-questions locally, requests a challenge from the verifier, and returns the answers for comparison. Your raw PIN is never sent or stored in browser storage; reloading the page clears it.",
  modeLabel: "Mode",
  tabs: { verify: "Verify", enroll: "Register", append: "Add Sub-Questions" },
  identityLabel: "Identity code",
  identityPlaceholder: "e.g. alice or did:zeta:demo:...",
  pinLabel: "PIN (4–6 digits)",
  pinPlaceholder: "Used only in browser memory",
  subjectIdLabel: "subjectId (UUID from registration; you may paste it)",
  subjectIdPlaceholder: "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  subjectIdHintStored:
    "A registration record for this identity code is stored on this device and has been filled in.",
  subjectIdHintMissing:
    "This browser has no registration record for this identity code. Paste the subjectId and manageToken you received at registration (the verifier cannot look them up again).",
  tokenLabel: "Manage token (manageToken; shown only once at registration)",
  submit: { enroll: "Register and create {n} sub-questions", verify: "Request a challenge and verify", append: "Add {n} sub-questions" },
  busy: "Computing…",
  clearCredential: "Clear local token",
  clearedNotice: "Cleared the subjectId and manage token from this browser (PIN was not stored).",
  invalidIdentity: "Identity code must be 1–128 non-whitespace characters.",
  invalidPin: "PIN must be 4–6 digits.",
  missingSubjectId:
    "subjectId not found. Enter the subjectId shown in the registration result, or finish registration in this browser.",
  missingToken: "manageToken not found. Paste the manage token shown only once at registration.",
  enrollSuccess: "Registration complete: created {n} variant sub-questions. Your PIN never left the browser.",
  verifyPassed: "Verified: all 4 answers are correct.",
  verifyFailed: "Not verified: this response has been invalidated. Please request a new challenge.",
  appendSuccess: "Added {n} variant sub-questions.",
  networkError: "Could not reach the verifier. Check your network and try again.",
  unknownError: "An unknown error occurred.",
  httpError: "The verifier returned an error (HTTP {status})",
  apiErrorFallback: "The verifier returned an error ({code})",
  apiErrors: {
    INVALID_PACKET: "Malformed packet.",
    SUBJECT_EXISTS: "This identity code is already registered. Verify with it or use another identity code.",
    UNKNOWN_SUBJECT: "Identity code not found. Please register first.",
    UNKNOWN_CHALLENGE: "Challenge not found. Please request a new one.",
    INSUFFICIENT_SUB_QUESTIONS: "Not enough sub-questions. Add more first.",
    CHALLENGE_EXPIRED: "The challenge expired. Please request a new one.",
    CHALLENGE_CONSUMED: "This challenge has already been used. Please request a new one.",
    RATE_LIMITED: "Too many attempts or requests. Please try again later.",
    AUTH_FAILED: "Invalid manage token.",
    INTERNAL_ERROR: "The verifier encountered an error. Please try again later.",
  },
  enrollResultTitle: "Registration result",
  enrollResultNote:
    "manageToken is returned only this once and is stored in this browser's localStorage (without your PIN) for 'Add Sub-Questions'. Do not share it. If you switch browsers or clear your data, you must keep subjectId and manageToken yourself to add sub-questions later.",
  challengeTitle: "This challenge",
  validUntil: "Valid until: {time} (120 seconds)",
  challengeSummary: "Questions: {n} (responses contain only positions and rule parameters, never rawdata)",
  verdictPass: "✔ Verified",
  verdictFail: "✘ Not verified",
  appendResultTitle: "Append result",
  appendResultBody: "The verifier stored {n} new sub-questions.",
  footer1:
    "DeZeta Phase 1 MVP (Mode B · 4 own sub-questions · exact match required). rawdata is derived only from the PIN and rule parameters; a 4–6 digit PIN has low entropy and can be brute-forced offline if the database leaks. This is a known limitation.",
  footer2: "This is a technical demo, not a production identity verification service.",
  langSwitcherLabel: "Language",
};

const MESSAGES: Record<Lang, Messages> = {
  "zh-TW": ZH_TW,
  "zh-CN": ZH_CN,
  ja: JA,
  en: EN,
};

export function getMessages(lang: Lang): Messages {
  return MESSAGES[lang];
}