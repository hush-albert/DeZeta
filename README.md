# DeZeta

**去中心化零信任身分核實 — 第一階段 MVP 技術示範**

A source-available technical demo of dynamic challenge–response identity verification with non-retained PINs, based on the architecture described in US 12,463,816 B2 and TW I906543 B.

[Live demo](https://DeZeta.m-data.org/) · [Technical overview](https://DeZeta.m-data.org/tech/) · [Protocol](docs/protocol.md) · [Architecture](docs/architecture.md) · [Security](SECURITY.md) · [Licensing](LICENSING.md) · [Patent notice](PATENT-NOTICE.md)

> **Status:** 技術示範，不是 production-ready 身分驗證服務。請先閱讀 [Safety & limitations](#安全與限制)。
>
> **License:** 社群版為 BSL 1.1（source-available），商業使用與專利實施另需商業授權。詳見 [LICENSING.md](LICENSING.md)。

## 這是什麼

DeZeta 的第一階段 MVP 把「比對靜態秘密」改成「動態挑戰與變異特徵比對」：

1. 使用者在**證明端（此 repo 的瀏覽器 App）**輸入 PIN。
2. PIN 只在瀏覽器記憶體中，經多組變異規則計算成不可逆的 `rawdata`；原始 PIN 不會上傳、不會存進 localStorage 或資料庫。
3. 證明端把生成的證明子題上傳到**核實端**的題庫；核實端只收到 `pin`（規則參數）、`garbler`（預留欄位）與 `rawdata`。
4. 核實時，核實端發出 4 題挑戰；證明端在本機計算答案並回傳；核實端與資料庫中的答案比對，**4 題全部命中才通過**。

## 功能

- **Browser-local PIN handling**：PIN 只存在 DOM 輸入與計算過程的記憶體中，不進 React state、localStorage、sessionStorage 或日誌。
- **決定性變異規則 v1**：PBKDF2-HMAC-SHA256 + 四種規則家族，實作於 `@dezeta/variant-core`。
- **模式 B 核實**：核實端不把答案資料送給證明端；每次挑戰固定 4 題本人子題、0 誘餌、精確全對。
- **挑戰安全機制**：120 秒有效期、一挑戰只能回應一次、連續失敗 5 次鎖定 60 秒。
- **題庫擴充**：註冊時生成 32 題；之後可用註冊時取得的管理權杖追加子題。
- **完整前後端**：`prover-web`（React + Vite）、`verifier-api`（Fastify）、`ledger-core`（SQLite）與共用協議套件都在這個 repo。

## 技術棧與結構

```text
apps/
  prover-web/        React + Vite 證明端：PIN 輸入、本機計算、註冊／核實／擴充；public/ 含 logo、favicon 與 /tech/ 技術說明頁
  verifier-api/      Fastify 核實端 API：註冊、挑戰、模式 B 核實
packages/
  protocol/          Zod 封包與 API schema、錯誤碼
  variant-core/      PIN 規則 v1（WebCrypto PBKDF2/HMAC）
  ledger-core/       SQLite migrations 與證明請求資料庫存取
docs/
  architecture.md    元件、資料流、信任邊界與專利模組對照
  protocol.md        封包格式、PIN 規則、HTTP API 契約
```

## 快速開始

環境基準：Node.js 26.13.1、pnpm 12.5.1。

```powershell
pnpm install
pnpm typecheck
pnpm test
pnpm build
```

### 本機執行

先建置並啟動核實端（預設 `http://127.0.0.1:8787`）：

```powershell
pnpm --filter @dezeta/verifier-api build
pnpm --filter @dezeta/verifier-api start
```

另一個終端啟動證明端：

```powershell
pnpm --filter @dezeta/prover-web dev
```

開啟 Vite 顯示的本機網址。開發伺服器會把 `/api` 代理到 `VITE_API_PROXY_TARGET`，預設為 `http://127.0.0.1:8787`。例如要改連其他核實端：

```powershell
$env:VITE_API_PROXY_TARGET = "http://127.0.0.1:8787"
pnpm --filter @dezeta/prover-web dev
```

### 環境變數

| 變數 | 元件的預設值 | 用途 |
|---|---|---|
| `HOST` | `127.0.0.1` | 核實端監聽位址。正式部署請交由反向代理，不要直接把 API 埠暴露到公網 |
| `PORT` | `8787` | 核實端監聽埠 |
| `DEZETA_DB_PATH` | `./data/dezeta.sqlite` | 核實端 SQLite 檔案路徑；設為 `:memory:` 可供測試 |
| `VITE_API_PROXY_TARGET` | `http://127.0.0.1:8787` | 證明端 Vite 開發代理的 `/api` 目標 |

核實端建置產物是 `apps/verifier-api/dist/server.js`；證明端建置產物是 `apps/prover-web/dist/`。託管的線上 demo 將靜態證明端與 `/api/v1/` 放在**同一個 origin**；本地開發則由 Vite proxy 重現同樣的瀏覽器端同源契約。

## 安全與限制

- PIN 是使用者輸入的 4–6 位數字，熵值低；依 US／TW 專利的字面實作，`rawdata` 只由 PIN 與 `pin` 規則參數決定，**沒有裝置密鑰**。若 `pin` 與 `rawdata` 同時外洩，攻擊者可以離線枚舉 PIN。
- 此 repo 沒有實作模式 A（證明端比對）、混淆／解混淆、防竊聽協定、雜訊混合器、生物特徵、硬體 PUF、區塊鏈／DID、KYC 或帳號復原。
- 此 repo 是技術示範，未經正式安全稽核；請勿輸入真實密碼或個資，也不要把它當作 production 身分驗證系統。
- 核實端 API 的伺服器端安全（HTTPS、反向代理、rate limit、資料庫備份、金鑰管理）不屬於這份 demo 的範圍。

詳細威脅模型與已知限制見 [SECURITY.md](SECURITY.md)。

## 授權與專利

本專案採**雙重授權**：

- **社群版**：Business Source License 1.1（BSL 1.1），另加非商業測試／評估用途授權；BSL 1.1 是 source-available，並非 OSI open-source license。依版本在 Change Date 後轉為 AGPLv3。
- **商業版**：商業 production 使用、SaaS、轉散布，以及專利實施（含 US 12,463,816 B2、TW I906543 B 及其他專利）需另行取得書面付費授權。

閱讀順序：

1. [LICENSE](LICENSE)：BSL 1.1 完整條款與參數（Licensor 為 Pei-Hua Hung & Cheng-Chang Tseng；商業聯絡方式見 [COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md)）。
2. [LICENSING.md](LICENSING.md)：雙重授權模式、社群版範圍與商業邊界摘要。
3. [PATENT-NOTICE.md](PATENT-NOTICE.md)：專利保留與開源測試授權範圍聲明。
4. [COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md)：商業／專利授權洽談方式。

本 repo 的授權文件不構成法律意見；正式對外發布前仍應由 US／TW 專利與著作權律師審閱。

## 貢獻與安全回報

- 發現安全問題：請依 [SECURITY.md](SECURITY.md) 私下回報，不要在公開 issue 貼出可利用細節或任何 PIN。
- 開發指引：[AGENTS.md](AGENTS.md)、[CONTRIBUTING.md](CONTRIBUTING.md)。本專案採雙重授權與專利保留，較大的程式貢獻需先確認貢獻條款。
