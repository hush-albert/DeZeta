# Contributing

感謝你對 DeZeta 的興趣。這個 repository 是公開技術示範，採雙重授權與專利保留政策，見 [LICENSING.md](LICENSING.md) 與 [PATENT-NOTICE.md](PATENT-NOTICE.md)。

## 開發指引

1. 先開 issue 或 discussion 說明問題／提案。
2. 安裝依賴並執行驗證：`pnpm install`、`pnpm typecheck`、`pnpm test`、`pnpm build`。
3. 不要提交真實 PIN、金鑰、憑證、個資或內部主機資訊。
4. 涉及協議、挑戰、PIN 規則或資料格式的變更，必須同步更新 `packages/protocol`、`docs/protocol.md` 與測試。
5. 程式與文件以繁體中文為主；程式識別字與 API 欄位使用英文。

## 貢獻與授權

因為本專案採 BSL 1.1＋商業授權雙重模式，並非所有貢獻都能自動納入既有條款。**在提交較大的程式貢獻前，請先開 issue 讓維護者確認貢獻授權、專利與商業再授權條款**；維護者有權不接受尚未完成授權確認的 pull request。

小型的錯字／文件修正可先提出 issue；也請勿提交來源不明或授權不相容的第三方程式碼。
