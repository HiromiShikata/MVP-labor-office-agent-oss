# labor-office-agent-mvp

Backend and deployment for the labor-office AI agent MVP (Cloudflare Workers, Hono, D1).

## Local run

Set `BASIC_AUTH_USERNAME` and `BASIC_AUTH_PASSWORD`, then run `npx wrangler dev`.

Consultation drafts and article candidates both use Workers AI `@cf/google/gemma-4-26b-a4b-it`, and no Anthropic key is needed. Each call reserves 1,000 output tokens and an input bound taken from the prompt's UTF-8 byte length, because each token covers at least one UTF-8 byte. A consultation whose subject and body alone make the input token bound exceed `CONSULTATION_MAX_INPUT_TOKENS` (8,000 tokens) is rejected with `400 input_too_long` before any model call. The bound is the prompt's UTF-8 byte length plus a 512-byte template allowance, because each token covers at least one UTF-8 byte. Workers AI token counts come from the response `usage` object and are converted to Neurons using the model's published input and output token rates and recorded in the daily UTC budget. The free daily cap is 10,000 Neurons. Rates come from the [Workers AI pricing page](https://developers.cloudflare.com/workers-ai/platform/pricing/).

The reservation now uses the exact UTF-8 prompt byte count and call bounds rather than the former 200,000-token output reservation, so the maximum reservation stays within the free allowance. A response without a `usage` object is recorded at the full reservation and routed to review. Gemma 3 12B is excluded because its model page returned 404 and its ID is unconfirmed.

## Grant candidates

Office principals can generate candidates with `POST /api/grant-candidates/generate` and list them with `GET /api/grant-candidates?clientId=...`. Candidates are based on recorded employee and consultation facts; each response shows confirmed and unconfirmed requirements and states `受給可否は社労士が確認します`. The system never declares eligibility.

## Neuron accounting

Each Workers AI response must report input and output token usage. Both the daily-cap reservation and the recorded usage use the published model-specific Neuron conversion; a response without a `usage` object is recorded at the full reservation and routed to review. Both calls are counted in the same daily UTC Neuron budget. Before each call the server reserves the maximum Neurons of that call and stops when the reservation would take the day past the free 10,000 Neurons; the consultation is still saved as `needs_review` with the reason `ai_budget_exhausted`.

## 個人データの利用目的

<p>労務相談への回答、入退社等の手続き案の作成、期限管理、根拠資料の表示およびAI品質評価のために利用します。この試作では、架空データではなく、顧問先から提供された実際の個人データのみを、労務相談への回答案作成、入退社等の手続き案作成、期限管理、根拠資料の表示およびAI品質評価のために取り扱います。利用目的と取り扱い方針を表示し、同意を記録してから個人データを書き込みます。</p>

## Authentication and tenancy

`BASIC_AUTH_USERNAME` and `BASIC_AUTH_PASSWORD` identify the office. Optional `CLIENT_CREDENTIALS` is a JSON array of `username`, `password`, and `clientId` objects for client principals. Client principals are restricted to their own client and cannot approve records.

## Evaluation

Evaluation judges agreement with the key facts in the MHLW Q&A conclusion: numbers with units, durations, ratios, polarity labels, and named legal terms. It does not require exact string equality.

Run retrieval evaluation with `npm run eval:retrieval`; it applies every migration, prints the per-case table and overall expected-article recall, and writes `eval/results/retrieval.json`. Run model comparison with `npm run eval:models -- --provider claude-cli --model claude-opus-5-5` or `npm run eval:models -- --provider workers-ai --model @cf/meta/llama-3.3-70b-instruct-fp8-fast`. The runner writes per-model JSON, including retrieval recall and expected-article citation rate, and regenerates `eval/results/summary.md`. The evaluation Worker requires `EVAL_TOKEN`, set as a Worker secret with `wrangler secret put EVAL_TOKEN -c wrangler.eval.toml`, and the runner requires `WORKERS_AI_EVAL_TOKEN` in its environment with the same value.

The Claude CLI provider authenticates only through `CLAUDE_CODE_OAUTH_TOKEN` and uses `ANTHROPIC_BASE_URL` set to the proxy endpoint of the environment. Never write or log a token. `MODEL_EVALUATION_RECORD` is the gate record in `src/domain/ai/model-evaluation-record.ts`, derived from `eval/results`; update it with each new evaluation. Only models marked `passed` may auto-answer.

Anthropic usage consumes the same daily cap as the Workers AI free quota: 110,000 micro-USD, derived from 10,000 Neurons × 0.011 USD per 1,000 Neurons = 0.11 USD. The cap is recorded by UTC day in `ai_usage.anthropic_micro_usd`.

## Consultation review requests

Clients and office principals can request a labor and social security attorney review with `POST /api/consultations/:id/review-request`. Auto-generated answers are labeled `AI による回答` in consultation responses.

## Procedure drafts, evidence materials and AI usage records

When `TENANT_AUTH_ENABLED` is `true`, `PUT /api/procedures/:id/draft` edits the application draft of a procedure, with the fields `displayName`, `address`, `employmentType`, `hiredOn`, `monthlyPayYen`, `applicableInsurance`, `prefecture` and `ageYears`. The edit succeeds only while the procedure and its draft are still `drafted`; after approval it returns `409` with `not_editable`. A successful edit records `edited_by` and `edited_at` on the draft. `POST /api/evidence-materials` registers tenant evidence with a `clientId`, or without one for tenant-wide material, which needs the Owner role or a tenant-visibility `evidence-register` grant. Tenant evidence is stored in `tenant_evidence_materials` and is never added to the shared `evidence` table or its search index. `GET /api/ai-usage-records?limit=&offset=` lists the AI execution records of the viewable clients, with `limit` from 1 to 100 (default 50). SuperAdmin receives `403` on all three routes.

## Deploy

### 起動

Actions タブで `Manual production deploy` を選び、`Run workflow` から起動します。`confirmation` に `DEPLOY_PRODUCTION` を入力した場合だけ本番配備を行います。空欄や異なる値では `wrangler deploy --dry-run` まで実行して終了します。`tenant_auth_enabled`（`true` または `false`）と `custom_route`（例: `app.example.com`）は必要な場合だけ入力できます。入力が空欄なら repository variable を使い、どちらも未設定なら tenant 認証 OFF、workers.dev のままです。

### D1 database id

`wrangler.toml` の `database_id` は置き換え用の文字 `__DB_ID__` のままにしてあり、本番の ID は repository に書きません。`Manual production deploy` は、Cloudflare アカウントにある `labor-office-agent-mvp` という名前の D1 から ID を読み取り、その job の中の `wrangler.toml` だけを置き換えてから migration と配備を行います。

本番の D1 に手元から `--remote` で接続する次の操作は、ID を入れてから実行します: `npx wrangler d1 migrations apply labor-office-agent-mvp --remote`、`npm run seed:demo:production`、`npx wrangler deploy`、D1 の time-travel restore。

1. `npx wrangler d1 list --json` で `labor-office-agent-mvp` の `uuid` を確認する。
2. `wrangler.toml` の `__DB_ID__` をその値に置き換える。
3. 操作が終わったら、置き換えた値を `__DB_ID__` に戻す。ID を commit しない。

ローカルの `npx wrangler dev` と `--local` の migration は ID を使わないため、`__DB_ID__` のままで動きます。
### Secrets と variables

次の repository secrets を登録します。

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `SSO_SECRET_KEY`
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `SES_ACCESS_KEY_ID`
- `SES_SECRET_ACCESS_KEY`
- `BASIC_AUTH_USERNAME`
- `BASIC_AUTH_PASSWORD`

次の repository variables は任意です。`TENANT_AUTH_ENABLED` は `true` または `false`、`CUSTOM_ROUTE` は bare hostname を指定します。workflow input が variable より優先されます。tenant 認証が ON のときは、`SSO_SECRET_KEY`、`STRIPE_SECRET_KEY`、`STRIPE_WEBHOOK_SECRET`、`SES_ACCESS_KEY_ID`、`SES_SECRET_ACCESS_KEY` の5つが必須で、Worker に登録されます。`BASIC_AUTH_USERNAME` と `BASIC_AUTH_PASSWORD` はデプロイ後のヘルスチェックで使用します。その他の Worker secret には触れません。

### Rollback

まず `npx wrangler versions list` で戻す先の version ID を確認し、次を実行します。

`npx wrangler versions deploy <version-id>@100 -y`

Worker の rollback では D1 は戻りません。D1 の復元は、まずオフラインで `npx wrangler d1 time-travel --help` と `npx wrangler d1 time-travel restore --help` を実行して正確な syntax を確認し、migration 前の timestamp を指定して、オーナーが手動で次を実行します。

`npx wrangler d1 time-travel restore labor-office-agent-mvp --timestamp="<migration前のRFC3339 timestamp>"`

## Tenant authentication

`TENANT_AUTH_ENABLED` defaults to OFF and is enabled only when set to exactly `true`. When enabled, use `POST /api/auth/login` with an email and password to receive a secure session cookie, and `POST /api/auth/logout` to clear it; `/health` and `/api/notice` remain public. Generate a SuperAdmin or Owner seed SQL statement with `TENANT_USER_PASSWORD=... npx tsx scripts/print-tenant-user-sql.ts --role SuperAdmin --email admin@example.com --tenant-id tenant-a --tenant-name "A Office"` (Owner requires a tenant ID).

When `TENANT_AUTH_ENABLED` is `true`, `POST /api/auth/login` and `GET /api/auth/sso/start` are rate limited by Cloudflare Rate Limiting bindings declared in `wrangler.toml` (`LOGIN_PAIR_RATE_LIMITER`, `LOGIN_IP_RATE_LIMITER`, `SSO_START_IP_RATE_LIMITER`). When a binding is missing, these routes return `503`. For local development only, set `CREDENTIAL_ATTEMPT_LIMIT=disabled` in an uncommitted `.dev.vars` file to run without these limits. Request bodies are limited to 16 KiB for login and 1 MiB for other routes, and the consultation subject and body are limited to the input token bound above.

When `TENANT_AUTH_ENABLED` is `true`, tenant users with the `user-and-role` scope can use `GET|POST /api/roles`, `PUT|DELETE /api/roles/:id`, `GET /api/users`, and the user role/client replacement routes. Users with `audit-log-view` can use `GET /api/audit-events`. These routes return `404` when the flag is off. Successful state changes and successful login/logout are recorded in the tenant audit log.

## Pre-push gate

The pre-push hook in `.githooks/pre-push` reads the refs being pushed from standard input. A push that only deletes a branch exits `0` at once, without running any check.

Otherwise the hook runs, in order:

1. `npm run lint`
2. `npm run typecheck`

A failing lint or typecheck stops the push with a non-zero exit status. The hook runs no tests.

The full test suite runs in the `ci` job of `.github/workflows/ci.yml` for every pull request. A pull request is complete only when its `ci` job passes on the latest head commit. To run tests related to a change before pushing, run `npx vitest related --run {changed files}` by hand.

Do not bypass the hook with `--no-verify`.

### Two-factor authentication and login throttling

When `TENANT_AUTH_ENABLED` is `true`, the Worker also needs these settings. A request that needs one of them returns `500` with `setting_missing` or `setting_invalid` and the setting name. Set them on the Worker before enabling tenant authentication.

- `TWO_FACTOR_SECRET_KEY` (secret): base64 of a random 32-byte key that encrypts TOTP secrets
- `TWO_FACTOR_ISSUER`: issuer name shown in the authenticator app
- `LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES`, `LOGIN_THROTTLE_IP_MAX_FAILURES`: failures allowed per account and per source address
- `LOGIN_THROTTLE_WINDOW_SECONDS`, `LOGIN_THROTTLE_LOCK_SECONDS`: counting window and lock duration

TOTP follows RFC 6238 (SHA-1, 6 digits, 30 seconds); each time step is accepted once. Over the limit, requests return `429` `too_many_attempts` with `Retry-After`.

- `GET /api/two-factor`: `{enabled, enabledAt, recoveryCodesRemaining}`
- `POST /api/two-factor/enrollment`, then `POST /api/two-factor/enrollment/confirm` `{code}`: returns `otpauthUri`, then 8 one-time recovery codes
- `POST /api/auth/login/two-factor` `{challengeToken, code}` or `{challengeToken, recoveryCode}`: completes a login whose `POST /api/auth/login` answered `twoFactorRequired`
- `POST /api/two-factor/recovery-codes` `{code}`: replaces all recovery codes with 8 new ones
- `POST /api/two-factor/disable` `{password, code}`
