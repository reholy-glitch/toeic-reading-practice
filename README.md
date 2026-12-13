# TOEIC Reading Interactive Practice (Q101–200)

TOEIC 閱讀測驗互動練習，包含 TEST 2 / TEST 3 題庫、即時解析、錯題重練與分數推估。

- 線上瀏覽：GitHub Pages（push 到 `main` 後由 GitHub Actions 自動部署）
- 進度與成績：預設存在瀏覽器 localStorage；設定 Supabase 後可登入帳號跨裝置同步

## 啟用雲端同步（Supabase 免費版）

1. 到 https://supabase.com 用 GitHub 或 Google 登入，建立一個免費專案。
2. 左側 **SQL Editor** → New query，貼上 `supabase/schema.sql` 的內容並執行（建立 `progress` 資料表與 row-level security，每位使用者只能存取自己的進度）。
3. **Settings → API** 複製 `Project URL` 與 `anon public` key，填入 `config.js`。
4. （可選）**Authentication → Providers → Email** 可關閉 "Confirm email"，註冊後即可直接登入，省去信箱確認步驟。
5. 把 `config.js` 的變更 push 上來，Pages 重新部署後，右下角「登入同步」即可使用。

`anon` key 可以公開：資料存取由 row-level security 保護，未登入或登入他人帳號都讀不到你的進度。

## 檔案

- `index.html` — 練習 app 本體（題目、解析、成績推估）
- `sync.js` — 雲端同步層（攔截 localStorage 寫入，登入後自動上傳/下載）
- `config.js` — Supabase 專案設定
- `supabase/schema.sql` — 後端資料表與權限設定
- `.github/workflows/pages.yml` — GitHub Pages 自動部署
