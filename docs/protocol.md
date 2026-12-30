# DeZeta 第一階段 MVP 通訊協議

- 版本：v1.1（公開版文件）
- 狀態：本 repo 的 `packages/protocol`、`packages/variant-core`、`packages/ledger-core` 與 `apps/verifier-api` 以此為契約
- 依據：US 12,463,816 B2、TW I906543 B 圖 8B／8D，以及《DeZeta 第一階段 MVP 系統模組與資料封包規格書》

## 1. 名詞與安全邊界

- **原始 PIN**：使用者輸入的 4–6 位數字，只在證明端記憶體處理，不得出現在網路請求、日誌或儲存空間。
- **`pin` 欄位**：PIN 轉換規則參數（uint32），不是原始 PIN。
- **`rawdata`**：規則計算後的變異數位碼資料，40 個大寫十六進位字元。
- **`garbler`**：預留的混淆參數欄位；本階段恆為 `null`（schema 接受 `null` 或 uint32，以相容專利圖式）。
- **證明端**：`apps/prover-web`（瀏覽器）；**核實端**：`apps/verifier-api`（伺服器）。
- **origin**：託管 demo 由同一個 origin 提供 UI 與 `/api/v1/`；本機開發以 Vite proxy 連到本機核實端。repo 目前不含 CORS 設定。

本階段範圍：

- 只做模式 B（核實端比對）。
- 每次挑戰固定 **4 題本人子題、0 誘餌、4 題精確全對**。
- `rawdata` 只以原始 PIN 與 `pin` 規則參數計算，不使用裝置密鑰。

## 2. 封包格式

### 2.1 證明請求子題（對齊專利 FIG. 8D）

```json
{
  "pin": 1394,
  "garbler": null,
  "rawdata": "B5AD98D21B2ABD75A5E8C547417E0868146CB503"
}
```

驗證規則（`PinSubQuestionSchema`）：

1. 只允許 `pin`、`garbler`、`rawdata` 三個鍵；缺少欄位或多出欄位都會被拒絕。
2. `pin` 為 uint32 整數（0–4,294,967,295）。
3. `garbler` 為 `null` 或 uint32 整數。
4. `rawdata` 符合 `/^[0-9A-F]{40}$/`。
5. 同一 PIN 與規則參數必須產生相同 `rawdata`；不同規則參數應產生互異結果。

### 2.2 模式 B 挑戰題目

核實端回傳給證明端的單題題目只允許：

```json
{ "position": 0, "pin": 1394, "garbler": null }
```

每次挑戰固定 4 題，全部是該使用者的子題。`position` 是題組中的位置（0–3）。題目不得含 `rawdata`、子題歸屬或其他可推測答案的欄位。

### 2.3 模式 B 回應

證明端回傳：

```json
{
  "responses": [
    { "position": 0, "rawdata": "B5AD98D21B2ABD75A5E8C547417E0868146CB503" }
  ]
}
```

限制：只允許 `position` 與 `rawdata`；必須剛好 4 題且 `position` 0–3 各一次；原始 PIN 不得出現在請求中。

## 3. PIN 轉換規則 v1

計算輸入只有原始 PIN（4–6 位數字）與規則參數 `r = pin`。不使用裝置密鑰。

1. 以固定的公開領域字串作為 salt，推導一次主鑰：

   ```text
   masterKey = PBKDF2-HMAC-SHA256(PIN, UTF8("dezeta/pin-master/v1"), iterations = K, dkLen = 32)
   ```

   預設 `K = 100000`；測試可用較小值，呼叫端可設定。

2. 依 `r % 4` 選出數位轉換家族 `transformedDigits`：

   | 家族 | 轉換 |
   |---|---|
   | 0 | 反轉數位順序 |
   | 1 | 左循環位移 `r % 長度` 位 |
   | 2 | 每位加 `(r >>> 8) % 10`，再 mod 10 |
   | 3 | 依 `(r >>> 8) & 1` 決定偶位優先或奇位優先的交錯排列 |

3. 計算並截取前 20 bytes：

   ```text
   rawdata = UPPERHEX(HMAC-SHA256(masterKey, "dezeta/answer/v1|" + r + "|" + transformedDigits))[0:40]
   ```

4. 計算後清除 PIN 與主鑰（JavaScript 僅能盡力而為）。

**已知安全性質**：依專利字面，只有 PIN 與公開規則參數；若 `pin` 與 `rawdata` 同時外洩，4–6 位 PIN 可被離線枚舉。MVP 以 PBKDF2 提高單次嘗試成本，並以挑戰限次／鎖定降低線上風險，但不宣稱已解決低熵問題。

### 3.1 Golden values（K = 1000）

| PIN | pin | transformedDigits | rawdata |
|---:|---:|---|---|
| 1234 | 1394 | 6789 | `B5AD98D21B2ABD75A5E8C547417E0868146CB503` |
| 1234 | 802 | 4567 | `493090AC9D5B2FA87D94803B97D0974F8C590085` |
| 1234 | 256 | 4321 | `01CB7F6BBD1C17E78B55CAC4E85FCF8EFCFEEB17` |
| 1234 | 0 | 4321 | `61BE89023E3CABEB2663C4DCB0AAC72C4CA5E8E9` |
| 0123 | 1394 | 3456 | `B813C0407E030818421D3D7DE323DA0D93714707` |

## 4. API 契約

所有路徑都在 `/api/v1` 下，使用 JSON。

### 4.1 請求／回應

| 方法 | 路徑 | 請求 | 回應／限制 |
|---|---|---|---|
| POST | `/api/v1/enrollments` | `{identityCode, subQuestions[]}` | `201 {subjectId, manageToken}`；首次建立 subject；重複身份代碼回 409。 |
| POST | `/api/v1/subjects/{subjectId}/sub-questions` | `{subQuestions[]}` | `201 {storedCount}`；需 `Authorization: Bearer <manageToken>`。 |
| POST | `/api/v1/challenges` | `{identityCode}` | `200 {challengeId, expiresAt, items[]}`；items 只含 `position`、`pin`、`garbler`。 |
| POST | `/api/v1/challenges/{challengeId}/responses` | `{responses[]}` | `200 {passed}`；同一挑戰僅能回應一次。 |
| GET | `/api/v1/health` | — | `{ok: true}`；無敏感資料。 |

- 子題上傳一次最多 256 題（schema 允許 1–256 題；實際挑戰需要至少 4 題 active 子題）。
- 身份代碼為 1–128 個非空白字元；它是字串鍵值，後續可替換為 DID。
- 註冊時只回傳一次 `manageToken`；伺服器只保存它的 SHA-256 雜湊。
- 錯誤回應格式：`{ "error": { "code": "...", "message": "..." } }`。
- 錯誤碼：`INVALID_PACKET`、`SUBJECT_EXISTS`、`UNKNOWN_SUBJECT`、`UNKNOWN_CHALLENGE`、`INSUFFICIENT_SUB_QUESTIONS`、`CHALLENGE_EXPIRED`、`CHALLENGE_CONSUMED`、`RATE_LIMITED`、`AUTH_FAILED`、`INTERNAL_ERROR`。
- 驗證失敗不揭露哪一題命中；原始 PIN 與完整回應 `rawdata` 不寫入日誌。

### 4.2 挑戰規則

- 每次挑戰固定 4 題本人子題；挑戰在 120 秒後過期。
- 一挑戰只能回應一次；成功與否都標記為 `consumed`。
- 連續失敗 5 次鎖定該身份 60 秒；成功後清除失敗計數。
- 4 題全部命中才回傳 `{ "passed": true }`；否則為 `{ "passed": false }`。

## 5. 驗證

- `pnpm typecheck` 通過。
- `pnpm test` 通過：封包 schema、挑戰不得含 `rawdata`、PIN 規則的決定性與 golden values、挑戰 4 題全中／重播／過期／鎖定。
- 目前有 37 個測試（protocol 9、variant-core 9、ledger-core 3、prover-web 6、verifier-api 10）。

## 變更紀錄

| 版本 | 日期 | 變更 |
|---|---|---|
| v1.0 | 2026-12-16 | 初版：封包 schema、模式 B 挑戰／回應契約、PIN 規則 v1、golden values |
| v1.1 | 2026-12-16 | 納入模式 B 範圍與「4 題本人、0 誘餌、精確全對」挑戰規則 |
| public | 2026-12-30 | 公開版文件：移除內部決策編號與部署路徑、修正回應題數限制、補齊錯誤碼與 API 狀態 |
