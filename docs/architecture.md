# DeZeta 第一階段 MVP 架構

本文件描述這個公開 repo 的元件、資料流、信任邊界與專利模組對照。實作位於 `apps/` 與 `packages/`，封包與 API 契約見 [protocol.md](protocol.md)。

延伸參考：線上互動技術說明頁 <https://dezeta.m-data.org/tech/>；其靜態原始檔位於 [apps/prover-web/public/tech/index.html](../apps/prover-web/public/tech/index.html)。

## 設計目標

1. 原始 PIN 只存在證明端記憶體；不上傳、不寫入儲存。
2. 核實端只保存證明請求子題（`pin`、`garbler`、`rawdata`），不保存原始 PIN。
3. 核實採模式 B：核實端只把變異資料送給證明端，答案資料留在核實端比對。
4. 第一階段使用 PIN、單一 SQLite 題庫與精確比對，先把挑戰—回應迴路跑通；後續再替換為生物特徵、混淆、雜訊與去中心化帳本。

## 元件與資料流

```text
┌────────────────────────────────────────────┐
│ 瀏覽器：apps/prover-web（React + Vite）     │
│                                            │
│  PIN 輸入（記憶體）                         │
│    └─ packages/variant-core                 │
│         PBKDF2-HMAC-SHA256 + HMAC           │
│    └─ apps/prover-web/src/prover.ts         │
│         buildSubQuestions / responses       │
│    └─ apps/prover-web/src/api.ts            │
└───────────────────┬────────────────────────┘
                    │ HTTPS，路徑 /api/v1/*
                    ▼
┌────────────────────────────────────────────┐
│ 核實端：apps/verifier-api（Fastify）        │
│    ├─ packages/protocol（Zod 驗證）         │
│    ├─ 挑戰建立、TTL、一次性、失敗鎖定        │
│    └─ packages/ledger-core（SQLite）        │
│         證明請求子題、挑戰、嘗試、審計        │
└────────────────────────────────────────────┘
```

託管的線上 demo 由同一個 origin 提供靜態證明端與核實端 API：UI 在 `/`，API 在 `/api/v1/`。本地開發時，Vite 將 `/api` proxy 到本機核實端，因此瀏覽器端仍是同源請求；repo 沒有加入 CORS 設定。若要把證明端與核實端拆到不同 origin，需另外設計 CORS 與安全策略。

## 證明端（apps/prover-web）

- **UI**：`src/App.tsx` 提供註冊、核實、擴充子題三個流程，以及繁中／简中／日本語／English 四語介面。
- **本機邏輯**：`src/prover.ts` 驗證 PIN 與身份代碼、生成 32 題子題、依挑戰題目計算回應。
- **密碼學**：`packages/variant-core/src/pin-rule.ts`。PIN 只作為 PBKDF2 的輸入，主鑰只用於後續 HMAC；每次 PIN 輸入只推導一次主鑰，再計算多個規則參數。
- **API client**：`src/api.ts` 以相對路徑 `/api/v1` 呼叫核實端；請求體只含變異資料／規則參數與證明子題，永遠不含 PIN。
- **儲存**：`src/storage.ts` 只在 localStorage 保存 `subjectId` 與 `manageToken`（供之後擴充子題）；不保存 PIN。
- **語言偏好**：localStorage 只保存語系選擇。

### PIN 規則 v1

```text
masterKey = PBKDF2-HMAC-SHA256(PIN, "dezeta/pin-master/v1", iterations = 100000, dkLen = 32)

family = pin % 4
transformedDigits = 依 family 對 PIN 位數做反轉／循環位移／數位偏移／交錯排列
rawdata = UPPERHEX(HMAC-SHA256(masterKey, "dezeta/answer/v1|" + pin + "|" + transformedDigits))[0:40]
```

`pin` 是 uint32 的規則參數，不是使用者 PIN。`garbler` 是為第二階段預留的欄位，目前為 `null`，不參與 v1 的 `rawdata` 計算。

已知限制：PIN 是 4–6 位數字，若 `pin` 與 `rawdata` 同時外洩，可被離線枚舉。詳細說明見 [SECURITY.md](../SECURITY.md)。

## 核實端（apps/verifier-api）

- **Fastify app**：`src/app.ts` 實作所有 `/api/v1` 路由。
- **驗證**：所有進出封包由 `packages/protocol` 的 Zod strict schema 解析；未知欄位會被拒絕。
- **挑戰**：從該使用者的 active 子題隨機抽 4 題；考題只含 `position`、`pin`、`garbler`。答案 `rawdata` 留在核實端。
- **時效**：挑戰 120 秒過期；每個挑戰只能回應一次；驗證後狀態變為 `consumed`。
- **鎖定**：連續失敗 5 次鎖定該 subject 60 秒；成功時清除失敗計數。
- **比對**：`rawdata` 以 `crypto.timingSafeEqual` 比較；4 題必須全部命中，才回傳 `{ "passed": true }`。
- **錯誤**：回應 `{ error: { code, message } }`；對外不揭露哪一題失敗。
- **啟動**：`src/server.ts` 讀取 `HOST`、`PORT`、`DEZETA_DB_PATH`；預設監聽 `127.0.0.1:8787`。

## 證明請求資料庫（packages/ledger-core）

SQLite schema（migrations 位於 `src/migrations.ts`）：

- `subjects`：使用者與 `identity_code`、管理權杖雜湊、失敗次數／鎖定時間。
- `pin_sub_questions`：每題的 `pin_rule`、`garbler`、`rawdata`、`status`。
- `challenges`：挑戰、模式、需要題數、狀態、核發／到期時間。
- `challenge_items`：挑戰與子題的對應及 position。
- `verification_attempts`：每次嘗試的通過與命中數量。
- `audit_events`：事件與非敏感的元資料。

`LedgerRepository` 使用交易處理建立、追加、挑戰與嘗試；不保存原始 PIN、裝置密鑰或完整回應 `rawdata`。目前沒有誘餌題、答案遮罩或裝置綁定欄位。

## 與專利模組的對照

本 MVP 是 US 12,463,816 B2／TW I906543 B 所述第一階段機制的簡化示範；以下是概念對照，不是專利範圍解釋：

| 專利概念 | 本 repo 的實作 |
|---|---|
| PIN 碼處理單元 800 | `packages/variant-core` 的規則 v1；由 `prover-web` 呼叫 |
| 參數處理單元 801 | 挑戰題目中的 `pin` 規則參數，經 `packages/protocol` 驗證後傳入規則計算 |
| 訊號收發單元 803 | `apps/prover-web/src/api.ts` |
| 比對單元 802 | 模式 A 才在證明端使用；本 MVP 不實作模式 A |
| 證明請求資料庫 100 | `packages/ledger-core` 的 SQLite 資料庫 |
| 驗證執行單元 101 | `apps/verifier-api/src/app.ts` |
| 數位信物產生器 17 | `prover-web` 的 `buildSubQuestions` |
| 混淆／解混淆 821／822 | 尚未實作；封包保留 `garbler` 欄位 |
| 雜訊混合器 62、生物特徵 200、區塊鏈／DID 60 | 尚未實作，列為後續階段 |

## 不在第一階段範圍

- 模式 A（證明端比對）與功能旗標。
- 誘餌子題、其他使用者子題混題、相符率門檻。
- 混淆、防竊聽協定、雜訊混合器、答案陣列。
- 生物特徵、硬體 PUF、DID、區塊鏈、NFT。
- 正式 KYC、帳號復原、跨裝置同步、production 金鑰管理。

## 本機執行與部署

本機執行方式見 [README.md](../README.md)。託管線上 demo 使用同一個 origin；repo 不包含任何特定主機、部署帳號或 secrets。production 部署需要自行補上 HTTPS、反向代理、全域 rate limit、資料庫備份、log 保護與正式的金鑰／存取控制。
