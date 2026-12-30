# AGENTS.md

本檔是 DeZeta 公開 repo 的專案特定開發指引，供開發者與 AI coding assistant 使用。

## 專案範圍

DeZeta 第一階段 MVP 技術示範，包含：

- `apps/prover-web`：React + Vite 證明端
- `apps/verifier-api`：Fastify 核實端 API
- `packages/protocol`：Zod 封包與 API schema
- `packages/variant-core`：PIN 規則 v1
- `packages/ledger-core`：SQLite 證明請求資料庫

## 常用指令

```powershell
pnpm install
pnpm typecheck
pnpm test
pnpm build
pnpm --filter @dezeta/prover-web dev
pnpm --filter @dezeta/verifier-api build
pnpm --filter @dezeta/verifier-api start
```

## 不可破壞的不變量

- 原始 PIN 只存在證明端記憶體；不得進 React state、localStorage、sessionStorage、日誌、網路請求或核實端資料庫。
- 核實端的挑戰回應只能有 `position`、`pin`、`garbler`；不得含 `rawdata` 或其他可推測答案的欄位。
- 模式 B 是唯一核實模式；目前每次挑戰固定 4 題本人子題、0 誘餌、精確全對。
- 以 `pnpm test` 與 `pnpm typecheck` 驗證；協議變更必須同步更新 `packages/protocol`、`docs/protocol.md` 與測試。
- 不要移除、改寫或弱化 `LICENSE`、`LICENSING.md`、`PATENT-NOTICE.md`、`COMMERCIAL-LICENSE.md` 的既有條款。
- 不要加入真實 PIN、金鑰、憑證、個資或特定環境的部署秘密。
