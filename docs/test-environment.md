# テスト環境（このPC）

本番に出す前に、新しい機能や Discord 連携・Bot を試してデバッグするための環境です。
このPCの Docker Desktop で、本番と同じ Dockerfile と compose の組み合わせで動かします。

- 開くアドレス: http://localhost:13090 （このPCからだけ。LAN や外には開いていない）
- 本番とは DB・Redis・アップロードの置き場がすべて別です。compose のプロジェクト名 `axelia-test` のボリュームに入ります。
- 本番の値（`.env`、鍵、DB の中身、バックアップ）は持ち込みません。
- Discord は開発用アプリとテスト用サーバーにだけつなぎます。本番の Bot と本番のサーバーにはつなぎません。
- 試してよいのは、この環境とテスト用サーバーの中だけです。本番への反映は、これまでどおり PR → マージ → デプロイの手順で行います。

## 置き場所と設定

- フォルダ: `C:\dev\axelia-test-env`（このリポジトリの worktree。試したいコミットへ切り替えて使う）
- 設定ファイル（どちらも git には入らない）
  - `.env`: compose の設定。プロジェクト名、使う compose ファイル、DB のパスワード、Bot のトークンなど
  - `backend/.env`: API の設定。テスト用に乱数で作った `SECRET_KEY` など
- 本番との違いは `docker-compose.test.yml` だけで、nginx を `127.0.0.1:13090` に開きます。
  13090 は Discord の開発用アプリに登録したリダイレクト先の番号です。

`.env` の中身（値は例。パスワードは乱数で作る）:

```
COMPOSE_PROJECT_NAME=axelia-test
COMPOSE_PATH_SEPARATOR=;
COMPOSE_FILE=docker-compose.yml;docker-compose.conoha.yml;docker-compose.test.yml
DB_PASSWORD=<乱数>
NEXT_PUBLIC_DEMO_MODE=true
```

`backend/.env` の中身:

```
ENVIRONMENT=demo
SECRET_KEY=<乱数>
DB_NAME=esports_db
DB_USER=esports_user
DB_PASSWORD=<.env と同じ値>
USE_REDIS_QUEUE=true
ALLOWED_ORIGINS=http://localhost:13090
FRONTEND_BASE_URL=http://localhost:13090
EXPOSE_API_DOCS=true
```

乱数は `python -c "import secrets; print(secrets.token_urlsafe(48))"` などで作ります。

## よく使う操作

`C:\dev\axelia-test-env` で PowerShell を開いて実行します。

| したいこと | コマンド |
|---|---|
| 起動（イメージも作り直す） | `docker compose up -d --build` |
| DB を最新の版にする | `docker compose run --rm api alembic upgrade head` |
| 状態を見る | `docker compose ps` |
| ログを見る | `docker compose logs -f api`（`worker`、`frontend`、`discord-bot` も同じ） |
| 止める（データは残る） | `docker compose stop` |
| 別のブランチを試す | `git checkout --detach <ブランチ>` のあと、起動と DB の更新 |
| データを全部消して作り直す | `docker compose down -v`（このテスト環境のボリュームだけが消える） |

起動のあとは、DB の更新を毎回行います。本番のデプロイと同じく、アプリは起動時にマイグレーションを流しません。

### 管理者アカウント

```
docker compose exec -T api python scripts/create_admin.py --email <メール> --username <名前>
```

パスワードは 1 回だけ表示されます。リポジトリには入れず、手元に控えてください。
ふつうのアカウントは画面の新規登録から作れます（メールの確認は不要）。

## Discord と Bot

Bot を動かすのは、Discord 連携を含むブランチを試すときだけです。

1. Discord の Developer Portal で、開発用アプリのリダイレクト先に `http://localhost:13090/discord/callback` を登録しておく。
2. `.env` に `COMPOSE_PROFILES=discord`、`DISCORD_BOT_TOKEN`、`DISCORD_GUILD_ID`（テスト用サーバー）、`BOT_API_TOKEN`（乱数）、`PUBLIC_WEB_URL=http://localhost:13090` を足す。
3. `backend/.env` に `DISCORD_CLIENT_ID`、`DISCORD_CLIENT_SECRET`、`DISCORD_REDIRECT_URI=http://localhost:13090/discord/callback`、`.env` と同じ `BOT_API_TOKEN` を足す。
4. 起動すると `discord-bot` も立ち上がり、テスト用サーバーでオンラインになります。

トークンとシークレットは画面やログに出さず、ファイルにだけ置きます。

## 気をつけること

- `docker compose config` は設定の値（パスワードなど）をそのまま表示します。共有する画面では使わないでください。
- `docker compose down -v` はこのフォルダのプロジェクトのデータだけを消します。本番とは無関係ですが、試したデータは戻りません。
- アップロードはコンテナのボリュームに保存されます（S3 は使わない）。
- メールの送信先（SMTP）は設定していません。メールは送られず、届く前提の確認はできません。
