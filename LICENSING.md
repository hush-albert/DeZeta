# Licensing & Patent Policy

DeZeta 第一階段 MVP 採**雙重授權**：社群／測試用途走 BSL 1.1，商業 production 使用與專利實施走另行付費的商業授權。此模式的目的，是在技術推廣與測試初期保留核心 US／TW 專利權益，同時不必把所有商業使用都擋在門外。

> 本文件是政策摘要，不構成法律意見；個別條款以簽署文件為準。公開使用前請由 US／TW 律師審閱 `LICENSE` 與 `PATENT-NOTICE.md`。

## 1. 社群版：BSL 1.1（source-available）

- 使用 `LICENSE` 所載 Business Source License 1.1。
- **BSL 1.1 不是 OSI 核准的 open source 授權**；社群版是 source-available，而非 OSI open-source。
- 非 production 使用與研究、測試、評估、展示，以及 `LICENSE` 的 Additional Use Grant 所允許的有限非商業 production-like 測試使用，依 BSL 1.1 條款進行。
- 商業 production 使用、以產品或服務方式提供、或其他未獲 Additional Use Grant 允許的 production 使用，需要另行取得商業授權。
- 依 BSL 1.1，於 Change Date（目前參數為 2030-12-30；之後每個版本可能有不同日期）後，該版本依 Change License——**GNU Affero General Public License v3（AGPLv3）**——提供的條件授權。BSL 1.1 對不同版本可能適用不同 Change Date。

## 2. 商業版：另簽付費授權

商業授權涵蓋（以實際簽署文件為準）：

- 商業 production、SaaS、內部營運使用或其他超出社群版範圍的使用。
- 散布、OEM、轉授權、技術支援與客製。
- 為實作 US 12,463,816 B2、TW I906543 B 或其他相關專利的專利實施授權。

僅有寫明並簽署的商業授權文件才授予商業使用權或專利實施權；[COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md) 只是洽談入口，不是授權要約。

## 3. 專利邊界

- BSL 1.1 條款本身沒有明示的專利授權；專利權保留，見 [PATENT-NOTICE.md](PATENT-NOTICE.md)。
- Change Date 後轉為 AGPLv3 時，授權範圍依 AGPLv3 條文（包括其專利條款）處理；超出該範圍的專利實施仍需商業授權。
- 將本 repo 開源、提交 issue 或進行社群測試，不構成對任何專利權的讓與或默示授權。

## 4. 貢獻

因為本專案採雙重授權並保留專利權，較大的程式貢獻需先與權利人確認貢獻條款與後續商業授權的可行性，詳見 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 5. 對外發布前檢查

- [x] `LICENSE` 的 Licensor 填入 Pei-Hua Hung & Cheng-Chang Tseng（New Taipei / Taipei, Taiwan）。
- [x] [COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md) 填入授權主體與商業聯絡窗口 `jctseng30@gmail.com`。
- [ ] 確認著作權與 US／TW 專利權人可以指定該授權主體與商業授權窗口。
- [ ] 由律師確認 BSL 1.1 參數、Change License、AGPLv3 的專利條款與貢獻政策。
