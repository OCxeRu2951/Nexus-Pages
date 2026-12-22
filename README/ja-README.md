# Nexus Pages

> [Nexus Bot](https://github.com/OCxeRu2951/Nexus-DiscordBot) の公開情報サイト

[![Cloudflare Pages](https://img.shields.io/badge/デプロイ先-Cloudflare%20Pages-f07830?logo=cloudflare&logoColor=white)](https://nexus.ocxeru.com)
[![License](https://img.shields.io/badge/ライセンス-AGPL--3.0-blue)](./LICENSE)

[Click here for the English README.](../README.md)

---

## 概要

Nexus PagesはNexus Botの公開情報サイトです。Bot導入ガイド・法的ドキュメント・申請状況確認ページを提供します。

## ページ一覧

| パス | 内容 |
| --- | --- |
| `/` | Bot紹介（機能一覧・開発進捗・導入手順） |
| `/changelog` | 更新履歴 |
| `/feedback` | フィードバックフォーム（GitHub の公開 Issue として送信） |
| `/apply-status` | 申請状況確認（ID検索） |
| `/terms` | 利用規約 |
| `/privacy` | プライバシーポリシー |

## 機能

- **導入ガイド** — 機能一覧・アニメーション付き進捗グラフ・ステップ別導入手順
- **更新履歴** — 日本語・英語のリリースノート
- **フィードバック** — Cloudflare Turnstile でボット送信を防ぐフォーム
- **申請状況確認** — 申請ID（`APL-YYYYMMDD-XXXX`）で承認・拒否状況を検索（内容・コメントは非表示）
- **ダーク / ライトモード** — システム設定に応じた自動切り替え・手動切り替え
- **多言語対応** — 日本語・英語
- **ミニマルデザイン** — オレンジ（`#f07830`）と黒（`#0f0e0c`）のテーマ

## 技術スタック

| レイヤー | 技術 |
| --- | --- |
| ページ | 静的HTML + CSS + Vanilla JS |
| API | Cloudflare Pages Functions |
| データベース | Turso (libSQL) — 読み取り専用（申請状況エンドポイントのみ） |
| ホスティング | Cloudflare Pages |

## プロジェクト構成

```dir
nexus-pages/
├── public/
│   ├── index.html          # Bot紹介ページ（機能一覧・開発進捗・導入手順）
│   ├── changelog.html      # 更新履歴
│   ├── feedback.html       # フィードバックフォーム
│   ├── feedback.js         # フィードバックフォームのスクリプト
│   ├── apply-status.html   # 申請状況確認
│   ├── terms.html
│   ├── privacy.html
│   ├── shared.css          # 共通スタイル（ダーク/ライトテーマ）
│   ├── shared.js           # テーマ・言語切り替え
│   ├── favicon.svg
│   └── _headers            # 静的ページのセキュリティヘッダー
├── functions/
│   └── api/
│       ├── _utils/
│       │   └── db.js
│       ├── applications/
│       │   └── [id].js      # 公開ステータスAPIエンドポイント
│       └── feedback.js      # フィードバック → GitHub Issue（Turnstile・Origin 確認）
├── .github/workflows/
│   └── deploy.yml           # main への push で Cloudflare Pages へデプロイ
├── wrangler.toml
└── package.json
```

## API

### `GET /api/applications/:id`

申請IDでステータスを返します。プライバシー保護のため、内容・コメントは**返しません**。

**リクエスト**

```
GET /api/applications/APL-20260514-XXXX
```

**レスポンス**

```json
{
  "id": "APL-20260514-XXXX",
  "status": "approved",
  "created_at": 1747180800000,
  "resolved_at": 1747267200000,
  "username": "example_user"
}
```

**statusの値:** `pending`（未処理） / `approved`（承認） / `rejected`（拒否） / `revoked`（取消）

## 開発環境のセットアップ

### 前提条件

- Node.js 24.22.1以上（22系なら22.23.4以上）
- Wrangler CLI

### セットアップ

```bash
git clone https://github.com/OCxeRu2951/Nexus-Pages.git
cd nexus-pages
npm install
```

プロジェクトルートに `.dev.vars` を作成します。

```env
TURSO_URL=libsql://your-db.turso.io
TURSO_AUTH_TOKEN=your_turso_token
# フィードバックフォームを使うときだけ必要
GITHUB_TOKEN=your_github_token
TURNSTILE_SITE_KEY=your_turnstile_site_key
TURNSTILE_SECRET_KEY=your_turnstile_secret_key
```

### ローカル起動

```bash
npm run dev
```

`http://localhost:8788` をブラウザで開いてください。

### デプロイ

```bash
npx wrangler pages deploy public --project-name=nexus-pages --branch=main
```

## 環境変数

| 名前 | 説明 |
| --- | --- |
| `TURSO_URL` | TursoデータベースのURL |
| `TURSO_AUTH_TOKEN` | Tursoの認証トークン |
| `GITHUB_TOKEN` | フィードバックの Issue 作成に使うトークン（Issues 権限のみ） |
| `TURNSTILE_SITE_KEY` | Cloudflare Turnstile のサイトキー（公開値） |
| `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile のシークレットキー（暗号化して登録） |

## 関連リポジトリ

- [Nexus Bot](https://github.com/OCxeRu2951/Nexus-DiscordBot) — Bot本体
- [Nexus Dashboard](https://github.com/OCxeRu2951/Nexus-Dashboard) — 管理ダッシュボード

## ライセンス

[AGPL-3.0](./LICENSE) © 2026 OCxeRu2951
