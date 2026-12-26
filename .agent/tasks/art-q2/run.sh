#!/bin/bash
set -eu
export PLAYWRIGHT_TEST_BACKEND_PORT=23802 PLAYWRIGHT_TEST_FRONTEND_PORT=23902
exec node_modules/.bin/playwright test --config=.agent/tasks/art-q2/playwright.config.js "$@"
