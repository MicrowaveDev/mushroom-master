# AC6 — Standard Mushroom unit command fails on the base revision

On Node 22.21.1 run npm run game:test. Both tests/web/home-season.test.js and tests/web/prep-screen.test.js import a chain including ArenaPanel.js and chronicle.css. Node throws ERR_UNKNOWN_FILE_EXTENSION before running their assertions. Reproduced with node --test on those files on unmodified 551a3ae4 and the candidate. The standard broad run reported 783 passes and two file failures.

For a diagnostic run, a temporary Node registerHooks preload returned an empty ESM module only for /home-field/chronicle.css. All 791 tests then passed. This does not establish a clean default gate. No loader or change to the unrelated stylesheet is included. Run browser checks without this preload. Native Telegram WebView remains unverified.
