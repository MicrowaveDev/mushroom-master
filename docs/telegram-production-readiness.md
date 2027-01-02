# Telegram Production Readiness

This is the Telegram launch checklist for Mushroom Battles. The game should also remain usable as a normal web game for visitors who arrive from Google or direct web links.

## What Is Implemented In Repo

- The production auth button uses a one-time Telegram bot-code handoff for web users.
- The backend still supports signed Telegram Mini App `initData`, but a Mini App is not required for normal web login.
- The server accepts browser-backed sessions through `/api/auth/web`. The standalone production screen offers Telegram and optionally Google. The OpenVapor frame offers browser guest play only. Its profile and ticket are never used as credentials. The development session button remains local only.
- Public auth endpoints are IP rate-limited in production to reduce account-creation and auth-code abuse.
- Auth links are generated as `https://t.me/<bot>?start=auth-<code>`, so they only require the bot username and webhook.
- Friend invites now use Telegram's native share link inside Telegram clients before falling back to browser share/clipboard.
- The server exposes `/api/bot/webhook` for Bot API updates.
- Game callback queries with `game_short_name` are answered through `answerCallbackQuery` with a launch URL.
- `/api/bot/game-score` can report a Telegram Game score through `setGameScore` when the client provides the Telegram game message context.
- The frontend captures `tgGameChatId`, `tgGameMessageId`, and `tgInlineMessageId` from Telegram Game launch URLs and reports the season score when a run completes.
- The HTML shell includes basic SEO, Open Graph, Twitter, and structured metadata for web search and Telegram link previews.
- Static SEO files ship from `web/public`: `robots.txt`, `sitemap.xml`, and `manifest.webmanifest`.

## Meadow release configuration

The server and production Compose default to `HOME_FIELD_ENABLED=true`,
`HOME_FIELD_G2=true`, `HOME_FIELD_RENDERER=phaser` and
`HOME_FIELD_FORCE_FALLBACK=false`. Keep HOME_BASE_PILOT unset or 0.
Check effective environment values before rollout. Existing explicit false
values still win. Confirm enabled, roots, renderer and forceFallback in an
authenticated bootstrap and exercise the real first visit with a saved run.

For a graphics incident set HOME_FIELD_FORCE_FALLBACK=true. Roots remains
available on static Home. For the previous presentation explicitly set
HOME_FIELD_G2=false. Also set HOME_FIELD_ENABLED=false for previous static Home.
Apply the environment change to the app process, refresh bootstrap and verify
the same player, run, shop and wallet. Restoring defaults requires clearing
explicit overrides and starting the app process with the updated configuration.
See [R6](meadow-release-plan.md) for local evidence and outstanding device checks.

## BotFather Setup

1. Create or configure the bot.
   - Set `TELEGRAM_BOT_TOKEN`.
   - Set `TELEGRAM_BOT_USERNAME` without `@`.

2. Configure bot profile media.
   - Upload localized media previews for the bot profile. These are not controlled by repo code.
   - A Telegram Mini App short name is optional for this deployment; the web auth flow does not use it.

3. Configure the classic Telegram Game.
   - Use BotFather `/newgame`.
   - Set the game short name to `TELEGRAM_GAME_SHORT_NAME` (`mushroom_master` by default).
   - Upload the game photo and GIF animation. Telegram uses these for in-chat game previews.
   - Point the game URL to the same production app URL or a game-specific landing URL.

4. Enable inline mode if you want richer share cards later.
   - The current app shares links and text.
   - Prepared inline messages / inline result cards require Bot API-side inline query handling and media assets.

## Required Production Env

```bash
NODE_ENV=production
PUBLIC_GAME_URL=https://mushroombattles.com/
TELEGRAM_GAME_URL=https://mushroombattles.com/
TELEGRAM_BOT_TOKEN=...
TELEGRAM_BOT_USERNAME=mushroom_game_bot
TELEGRAM_GAME_SHORT_NAME=mushroom_master
TELEGRAM_WEBHOOK_SECRET=<random-long-secret>
POSTGRES_DB=mushroom_battles
POSTGRES_USER=mushroom_user
POSTGRES_PASSWORD=<strong-url-safe-password-from-openssl-rand-hex-32>
```

`PUBLIC_GAME_URL` is used for public links and previews. `TELEGRAM_GAME_URL` is used when Telegram presses the Play button on a Game message. They can be the same URL.

Docker Compose production sets `DATABASE_URL` automatically for the app container as `postgres://$POSTGRES_USER:$POSTGRES_PASSWORD@postgres:5432/$POSTGRES_DB`.
Because the password is embedded in a URL, generate it with `openssl rand -hex 32` or use only letters, numbers, `.`, `_`, `~`, and `-`.

## Webhook Setup

Register the webhook after deploy:

```bash
curl "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
  -H "Content-Type: application/json" \
  -d "{
    \"url\": \"https://mushroombattles.com/api/bot/webhook\",
    \"secret_token\": \"$TELEGRAM_WEBHOOK_SECRET\",
    \"allowed_updates\": [\"message\", \"callback_query\"]
  }"
```

Production refuses unauthenticated webhook requests unless `X-Telegram-Bot-Api-Secret-Token` matches `TELEGRAM_WEBHOOK_SECRET`.

The browser-to-bot Telegram login path also depends on this webhook. When a player opens the bot link and sends `/start auth-...`, Telegram must deliver that update to `/api/bot/webhook` so the waiting browser session can complete.

## Nginx Setup

The repo includes a production nginx helper:

```bash
# Print the generated config without changing the server.
app/scripts/operations/setup-nginx-production.sh

# First install HTTP reverse proxy so certbot can complete ACME challenges.
sudo app/scripts/operations/setup-nginx-production.sh --install --tls off

# Request the certificate after DNS points mushroombattles.com at the server.
sudo certbot certonly --webroot -w /var/www/certbot \
  -d mushroombattles.com -d www.mushroombattles.com

# Reinstall with HTTPS redirect and TLS proxying enabled.
sudo app/scripts/operations/setup-nginx-production.sh --install --tls on
```

The script defaults to proxying nginx to the Node app on `127.0.0.1:3021`. Use `--port <PORT>` if production runs the app on another port.

The helper leaves HTTP/2 disabled to mitigate NGINX2Root (CVE-2026-123007).
Enable it only after verifying that the host's nginx package contains the
security fixes, such as upstream 1.30.7 / 1.31.9 or a confirmed distribution
backport. See the [upstream security release](https://nginx.org/en/CHANGES-1.30).

## Docker Compose Setup

### Google sign-in

Google sign-in is optional and disabled by default. Set `ENABLE_GOOGLE_AUTH=1`
and `GOOGLE_CLIENT_ID=<web-client-id>.apps.googleusercontent.com` in the production
env file. Compose passes both values to the app. Startup rejects enabled Google
auth without a valid client ID. This GIS ID-token flow does not need a client
secret; the server verifies signature, audience, issuer and expiry through
`google-auth-library` and validates the redirect double-submit CSRF token.

In Google Auth Platform, configure a **Web application** OAuth client with:

- Authorized JavaScript origin: `https://mushroombattles.com`
- Authorized redirect URI: `https://mushroombattles.com/api/auth/google/callback`

If serving login directly on `www`, register its exact origin and callback too,
or redirect it to the canonical host. The same OAuth client as Meat can be used
only after adding Mushroom's origin and callback. Google consent/test-user
settings must allow the intended players.

Run the documented update helper after configuring the env file, then check
`/api/app-config` for `googleAuthEnabled: true` and the correct callback. Verify
one real Google login, logout and returning login in a regular browser. Google
login is intentionally hidden inside Telegram. Without credentials, leave the
feature disabled; the Telegram flow continues to work.

Google profiles use the verified Google `sub`, never email, in the separate
`google:<sub>` namespace in the existing legacy `players.telegram_id` field,
consistent with its existing namespaced browser identities. Sessions use
provider `google`. This is additive and requires no schema/data migration.
Neither raw tokens nor email/avatar claims are stored. Google and Telegram
profiles remain separate; explicit account linking is a later feature.

The repo includes a production Docker Compose setup with one app container and one Postgres container:

```bash
# If this server was previously running the PM2 setup, stop it first.
pm2 delete mushroom-battles || true
pm2 save || true

# Make sure .env contains production values before running this.
app/scripts/operations/setup-docker-production.sh --check-only
app/scripts/operations/setup-docker-production.sh

# Pull the Postgres image before starting, useful on first deploy.
app/scripts/operations/setup-docker-production.sh --pull

# If you keep production secrets outside .env:
app/scripts/operations/setup-docker-production.sh --env-file .env.production
```

The app container listens on `127.0.0.1:${PORT:-3021}` on the host, so nginx can keep proxying to `127.0.0.1:3021`. The Postgres data is stored in the named Docker volume `mushroom-master_mushroom_battles_postgres` unless the Compose project name is overridden.

The setup script refuses to start unless the selected env file includes `POSTGRES_PASSWORD`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, and `TELEGRAM_WEBHOOK_SECRET`. `DATABASE_URL` is injected into the app container from the Compose file so production uses the Postgres service, not SQLite.

Useful server checks:

```bash
docker compose --env-file .env -f docker-compose.production.yml ps
docker compose --env-file .env -f docker-compose.production.yml logs -f app
curl -I http://127.0.0.1:3021
```

Routine production updates should use the update helper. It pulls `origin/main`,
synchronizes submodule URLs, initializes/fetches recursive submodules at the
commit pinned by Mushroom Master, aggressively prunes safe Docker/repo build
cache by default, rebuilds the app container, and waits for `/api/health`.
Initial submodule cloning and later pointer updates are both shown in the
command output:

```bash
bash/update-production-server.sh
bash/update-production-server.sh --logs
bash/update-production-server.sh --preflight-cleanup
```

Back up the production database before risky deploys:

```bash
docker compose --env-file .env -f docker-compose.production.yml exec postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' > mushroom_battles.dump.sql
```

## Sending Real Game Messages

To get Telegram's in-chat Game preview and scoreboard UI, the bot must send a Game message, not only a Mini App link:

```bash
curl "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/sendGame" \
  -H "Content-Type: application/json" \
  -d "{
    \"chat_id\": \"<chat-id>\",
    \"game_short_name\": \"$TELEGRAM_GAME_SHORT_NAME\"
  }"
```

Telegram will render the game photo/GIF from BotFather and attach a Play button. When a user taps Play, Telegram sends a callback query to `/api/bot/webhook`; the server answers it with the launch URL.

## In-Chat Scores

Telegram scoreboards work only for messages created by `sendGame` or inline game results. To update the score, the server must call `setGameScore` with:

- `user_id`: Telegram user id
- `score`: non-negative integer
- either `chat_id` + `message_id`
- or `inline_message_id`

The repo exposes `/api/bot/game-score`, but the production client still needs the game-message context. Recommended launch path:

1. User opens from a Telegram Game message.
2. The callback launch URL includes `tgGameChatId`, `tgGameMessageId`, or `tgInlineMessageId`.
3. The frontend stores that context for the session.
4. On run completion, the frontend submits the season score to `/api/bot/game-score`.
5. The backend calls `setGameScore`; Telegram updates the in-chat scoreboard.

Current Mushroom Battles score formula:

```text
score = season_points_after_run
```

This keeps Telegram's scoreboard aligned with the in-app season ladder. If you prefer single-run virality instead, use:

```text
score = wins * 100 + rounds_completed * 10 + max(0, lives_remaining)
```

Pick one before launch and do not change it casually, because Telegram high scores only increase unless `force=true` is used.

## Preview Assets

There are three preview layers:

- **Bot profile media previews**: upload in BotFather for the Main Mini App.
- **Classic Game preview photo/GIF**: upload in BotFather for `/newgame`.
- **Web link previews**: served from `web/index.html` Open Graph tags.

Before launch, create final media:

- square bot icon
- Mini App profile preview video/GIF
- Game animation GIF showing artifact packing and a battle result
- link preview image at a stable public URL
- verify `https://mushroombattles.com/ui/mushroom-panel-trim.png` is replaced with the final polished preview image URL if the launch artwork changes

## Manual QA In Telegram

Run these tests on real Telegram mobile clients:

- Open from bot profile Launch App.
- Open from `https://t.me/<bot>/<app>?startapp=entry_private`.
- Open from a group mention reply.
- Open from a `sendGame` message.
- Confirm `answerCallbackQuery` opens the app without a stuck loading spinner.
- Complete a run from a Game message and verify `setGameScore` updates the chat scoreboard.
- Share a friend invite from inside Telegram and confirm the share sheet opens.
- Check Android and iOS safe areas, fullscreen behavior, haptics, and Back button behavior.

## Known Remaining Work

- Add inline query handling if you want rich replay/result cards rather than text/link sharing.
- Replace the current Open Graph image with a polished production preview image.
- Revisit whether Game scores should mirror season points or single-run performance after the first test cohort.

## Official References

- Telegram Bot API Games: https://core.telegram.org/bots/api#games
- `answerCallbackQuery`: https://core.telegram.org/bots/api#answercallbackquery
- `setGameScore`: https://core.telegram.org/bots/api#setgamescore
- Telegram Mini Apps: https://core.telegram.org/bots/webapps
