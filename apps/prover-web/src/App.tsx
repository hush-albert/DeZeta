import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import {
  ApiError,
  appendSubQuestions,
  createChallenge,
  createEnrollment,
  submitChallengeResponses,
  type ChallengeResult,
  type EnrollmentResult,
} from "./api";
import {
  DATE_LOCALE,
  HTML_LANG,
  LANGS,
  fill,
  getMessages,
  loadLang,
  saveLang,
  type Lang,
  type Messages,
} from "./i18n";
import {
  APPEND_SUB_QUESTION_COUNT,
  INITIAL_SUB_QUESTION_COUNT,
  buildChallengeResponses,
  buildSubQuestions,
  validateIdentityCode,
  validatePin,
} from "./prover";
import {
  clearCredential,
  loadCredential,
  saveCredential,
  type StoredCredential,
} from "./storage";

type Tab = "enroll" | "verify" | "append";
type NoticeKind = "ok" | "error" | "info";

interface Notice {
  kind: NoticeKind;
  text: string;
}

function describeError(error: unknown, t: Messages): string {
  if (error instanceof ApiError) {
    if (error.status === 0 || error.code === "NETWORK_ERROR") return t.networkError;
    const mapped = t.apiErrors[error.code];
    if (mapped) return mapped;
    if (error.code.startsWith("HTTP_")) return fill(t.httpError, { status: error.status });
    return fill(t.apiErrorFallback, { code: error.code });
  }
  if (error instanceof Error) return error.message;
  return t.unknownError;
}

export default function App() {
  // 四語介面：語言偏好存 localStorage（key dezeta.lang.v1，不會存 PIN）。
  const [lang, setLang] = useState<Lang>(() => loadLang());
  const [tab, setTab] = useState<Tab>("verify");
  const [identityCode, setIdentityCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [enrollment, setEnrollment] = useState<EnrollmentResult | null>(null);
  const [challenge, setChallenge] = useState<ChallengeResult | null>(null);
  const [passed, setPassed] = useState<boolean | null>(null);
  const [appendedCount, setAppendedCount] = useState<number | null>(null);
  const [stored, setStored] = useState<StoredCredential | null>(null);
  const [subjectId, setSubjectId] = useState("");
  const [token, setToken] = useState("");
  const pinRef = useRef<HTMLInputElement>(null);

  const t = getMessages(lang);
  const tabs: { id: Tab; label: string }[] = [
    { id: "verify", label: t.tabs.verify },
    { id: "enroll", label: t.tabs.enroll },
    { id: "append", label: t.tabs.append },
  ];

  useEffect(() => {
    saveLang(lang);
    document.documentElement.lang = HTML_LANG[lang];
    document.title = t.pageTitle;
  }, [lang, t]);

  // 身份代碼變動時，讀出此瀏覽器先前保存的 subjectId／管理權杖（不含 PIN）。
  useEffect(() => {
    const credential = identityCode ? loadCredential(identityCode.trim()) : null;
    setStored(credential);
    setSubjectId(credential ? credential.subjectId : "");
    setToken(credential ? credential.manageToken : "");
  }, [identityCode]);

  function clearPinInput(): void {
    if (pinRef.current) pinRef.current.value = "";
  }

  function switchTab(next: Tab): void {
    if (busy) return;
    setTab(next);
    setNotice(null);
    setChallenge(null);
    setPassed(null);
    setAppendedCount(null);
    clearPinInput();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (busy) return;

    const code = identityCode.trim();
    if (validateIdentityCode(code) !== null) {
      setNotice({ kind: "error", text: t.invalidIdentity });
      return;
    }

    // PIN 只從 DOM 輸入框讀進區域變數，不進 React state／localStorage／console。
    let pin = pinRef.current?.value ?? "";
    if (validatePin(pin) !== null) {
      setNotice({ kind: "error", text: t.invalidPin });
      return;
    }

    const credential = loadCredential(code);
    const manageToken = token.trim() || (credential ? credential.manageToken : "");
    const effectiveSubjectId = subjectId.trim() || (credential ? credential.subjectId : "");
    if (tab === "append") {
      if (!effectiveSubjectId) {
        setNotice({ kind: "error", text: t.missingSubjectId });
        return;
      }
      if (!manageToken) {
        setNotice({ kind: "error", text: t.missingToken });
        return;
      }
    }

    setBusy(true);
    setNotice(null);
    try {
      if (tab === "enroll") {
        setEnrollment(null);
        const subQuestions = await buildSubQuestions(pin, INITIAL_SUB_QUESTION_COUNT);
        const result = await createEnrollment(code, subQuestions);
        saveCredential(code, result);
        setStored(result);
        setSubjectId(result.subjectId);
        setToken(result.manageToken);
        setEnrollment(result);
        if (identityCode !== code) setIdentityCode(code);
        setNotice({
          kind: "ok",
          text: fill(t.enrollSuccess, { n: subQuestions.length }),
        });
      } else if (tab === "verify") {
        setPassed(null);
        setChallenge(null);
        const current = await createChallenge(code);
        setChallenge(current);
        const responses = await buildChallengeResponses(pin, current.items);
        const result = await submitChallengeResponses(current.challengeId, responses);
        setPassed(result.passed);
        setNotice(
          result.passed
            ? { kind: "ok", text: t.verifyPassed }
            : { kind: "error", text: t.verifyFailed },
        );
      } else {
        setAppendedCount(null);
        const subQuestions = await buildSubQuestions(pin, APPEND_SUB_QUESTION_COUNT);
        const result = await appendSubQuestions(effectiveSubjectId, manageToken, subQuestions);
        setAppendedCount(result.storedCount);
        setNotice({
          kind: "ok",
          text: fill(t.appendSuccess, { n: result.storedCount }),
        });
      }
    } catch (error) {
      setNotice({ kind: "error", text: describeError(error, t) });
    } finally {
      pin = "";
      clearPinInput();
      setBusy(false);
    }
  }

  function forgetCredential(): void {
    const code = identityCode.trim();
    if (code) clearCredential(code);
    setStored(null);
    setToken("");
    setSubjectId("");
    setNotice({ kind: "info", text: t.clearedNotice });
  }

  const submitLabel = busy
    ? t.busy
    : tab === "enroll"
      ? fill(t.submit.enroll, { n: INITIAL_SUB_QUESTION_COUNT })
      : tab === "verify"
        ? t.submit.verify
        : fill(t.submit.append, { n: APPEND_SUB_QUESTION_COUNT });

  return (
    <div className="app">
      <header className="site-header">
        <div className="container header-inner">
          <a className="brand" href="/" aria-label="DeZeta">
            <img src="/dezeta_logo_transparent.png" alt="DeZeta" width="160" height="55" />
          </a>
          <div className="header-controls">
            <nav className="header-nav" aria-label="Site links">
              <a href="/tech/">{t.navTech}</a>
            </nav>
            <div className="lang-switcher" role="group" aria-label={t.langSwitcherLabel}>
              {LANGS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={item.id === lang ? "lang-btn is-active" : "lang-btn"}
                  aria-pressed={item.id === lang}
                  onClick={() => setLang(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="container main">
        <p className="eyebrow">{t.eyebrow}</p>
        <h1>{t.pageTitle}</h1>
        <p className="lede">{t.lede}</p>

        <div className="tabs" role="tablist" aria-label={t.modeLabel}>
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={tab === item.id ? "tab is-active" : "tab"}
              onClick={() => switchTab(item.id)}
              disabled={busy}
            >
              {item.label}
            </button>
          ))}
        </div>

        <form className="panel form" onSubmit={handleSubmit} noValidate autoComplete="off">
          <label className="field">
            <span>{t.identityLabel}</span>
            <input
              name="identityCode"
              type="text"
              value={identityCode}
              onChange={(event) => setIdentityCode(event.target.value)}
              placeholder={t.identityPlaceholder}
              maxLength={128}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
            />
          </label>

          <label className="field">
            <span>{t.pinLabel}</span>
            <input
              ref={pinRef}
              name="pin"
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoComplete="off"
              placeholder={t.pinPlaceholder}
            />
          </label>

          {tab === "append" && (
            <>
              <label className="field">
                <span>{t.subjectIdLabel}</span>
                <input
                  name="subjectId"
                  type="text"
                  value={subjectId}
                  onChange={(event) => setSubjectId(event.target.value)}
                  spellCheck={false}
                  autoComplete="off"
                  placeholder={t.subjectIdPlaceholder}
                />
                <small className="hint">
                  {stored ? t.subjectIdHintStored : t.subjectIdHintMissing}
                </small>
              </label>
              <label className="field">
                <span>{t.tokenLabel}</span>
                <input
                  name="manageToken"
                  type="password"
                  value={token}
                  onChange={(event) => setToken(event.target.value)}
                  spellCheck={false}
                  autoComplete="off"
                />
              </label>
            </>
          )}

          <div className="actions">
            <button type="submit" className="btn-primary" disabled={busy}>
              {submitLabel}
            </button>
            {tab === "append" && stored && (
              <button type="button" className="btn-secondary" disabled={busy} onClick={forgetCredential}>
                {t.clearCredential}
              </button>
            )}
          </div>
        </form>

        {notice && (
          <div role="status" className={"notice notice-" + notice.kind}>
            {notice.text}
          </div>
        )}

        {tab === "enroll" && enrollment && (
          <section className="panel result" aria-label={t.enrollResultTitle}>
            <h2>{t.enrollResultTitle}</h2>
            <dl>
              <dt>subjectId</dt>
              <dd><code>{enrollment.subjectId}</code></dd>
              <dt>manageToken</dt>
              <dd><code className="token">{enrollment.manageToken}</code></dd>
            </dl>
            <p className="hint">{t.enrollResultNote}</p>
          </section>
        )}

        {tab === "verify" && challenge && (
          <section className="panel result" aria-label={t.challengeTitle}>
            <h2>{t.challengeTitle}</h2>
            <p>challengeId：<code>{challenge.challengeId}</code></p>
            <p>
              {fill(t.validUntil, {
                time: new Date(challenge.expiresAt).toLocaleTimeString(DATE_LOCALE[lang], {
                  hour12: false,
                }),
              })}
            </p>
            <p>{fill(t.challengeSummary, { n: challenge.items.length })}</p>
            {passed !== null && (
              <p className={passed ? "verdict verdict-pass" : "verdict verdict-fail"}>
                {passed ? t.verdictPass : t.verdictFail}
              </p>
            )}
          </section>
        )}

        {tab === "append" && appendedCount !== null && (
          <section className="panel result" aria-label={t.appendResultTitle}>
            <h2>{t.appendResultTitle}</h2>
            <p>{fill(t.appendResultBody, { n: appendedCount })}</p>
          </section>
        )}
      </main>

      <footer className="site-footer">
        <div className="container">
          <p>{t.footer1}</p>
          <p>{t.footer2}</p>
        </div>
      </footer>
    </div>
  );
}