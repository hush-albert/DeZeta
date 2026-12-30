# Security Policy

## 專案定位

DeZeta 第一階段 MVP 是技術示範，不是 production-ready 身分驗證服務。請不要輸入真實密碼、PIN、個資或任何生產秘密；demo 不應被用來保護實際帳號。

## 已知安全限制

- PIN 是 4–6 位數字。依目前專利字面的設計，`rawdata` 只由 PIN 與 `pin` 規則參數決定，沒有裝置密鑰；若 `pin` 與 `rawdata` 同時外洩，可被離線枚舉。
- 核實端以單一 SQLite 檔案保存題庫與挑戰狀態；沒有 production 等級的 HA、備份或正式金鑰管理。
- 目前未實作模式 A、混淆、防竊聽協定、雜訊混合器、生物特徵、硬體 PUF、DID／區塊鏈。
- 瀏覽器端的記憶體清除只能盡力而為；JavaScript 無法提供硬體等級的零殘留保證。

## 回報安全問題

請不要在公開 issue 貼出可利用細節、PIN、管理權杖或個資。請透過本 GitHub repository 的 **Security → Report a vulnerability**（GitHub Security Advisories）私下回報，或依維護者公告的私下管道聯絡。回報時請提供：

- 受影響的檔案／版本／commit
- 重現步驟與影響
- 建議修補方式（如有）

本專案是技術示範，不承諾回應時間或 bug bounty。
