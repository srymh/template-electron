# Electron Template

Electron desktop app、Vite/React renderer、共有 TypeScript package をまとめた pnpm workspace のテンプレートです。

| Screenshot (Windows)               | Screenshot (macOS)                         |
| ---------------------------------- | ------------------------------------------ |
| ![screenshot](docs/screenshot.png) | ![screenshot mac](docs/screenshot_mac.png) |

## 動作環境

- Node.js（`node:sqlite` を使えるバージョン）
- pnpm 11

## 新しいアプリを作る

次の仮の名前を、アプリの名前に置き換えます。

- `your-app-name`・`@your-app-name/*`: package 名
- `Your App Name`: 画面に表示するアプリ名
- `apps/desktop/electron-builder.json5` の `appId`・`productName`
- `~/.your-app-name/`: アプリのデータの保存先
- `YOUR_APP_NAME_STORAGE_ROOT`: 保存先を差し替える環境変数（`apps/desktop/src/main/infra/paths.ts`）

サンプルの機能（Todo・保存機能デモ）が不要なら、各層の登録とあわせて取り除きます。

## 使い方

```bash
pnpm install
```

```bash
pnpm dev
```

```bash
pnpm build
```

- `pnpm dev`: web の dev server と Electron app を並列で起動します。
- `pnpm build`: web をビルドしてから desktop をパッケージングします。成果物は `apps/desktop/release/<version>/` に出力されます。
- `pnpm test`・`pnpm typecheck`・`pnpm lint`・`pnpm format`: テスト・型チェック・lint・整形を実行します。

実データを使わずに動作を確かめるときは、保存先を絶対パスで差し替えます。この間は二重起動の防止も外れるため、ふだんのアプリと並べて起動できます。Chromium の設定と `localStorage` は切り替わりません。

```bash
YOUR_APP_NAME_STORAGE_ROOT=/tmp/your-app-name-test pnpm dev
```

## ライセンス

MIT License
