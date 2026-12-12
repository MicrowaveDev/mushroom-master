# CG · #11

Base 2a47a3ac53c865302c5f8a9f4c0d0838e195f25d · raw/reviewed.sha256 b85c13f15496d5dcc5e91678652674041c1b21549cdcde1eebbaa634f043ee29

## AC1 PASS

Standing local permission in AGENTS, active contracts, prompts and queue. C remains BLOCKED for art. A2 passed. Input verdicts and recorded manifest digests checked against task files.

raw/inputs.txt, raw/queue.txt, raw/prompt.txt

## AC2 PASS

Queue lines 27–33 give text-only prompt, no image parameters, fresh supplied capture and hash checks, authored option and ordered commands. No actual generation in CG.

raw/queue.txt, raw/prompt.txt, raw/cli.txt

## AC3 PASS

CLI rejects paid calls even with flags, incomplete PNGs, comparison images and rejected source/candidate hashes. Reference generation remains exhausted. Candidate evidence and absolute visual checks still required before human review.

raw/cli.txt, raw/queue.txt

## AC4 PASS

CLI 66/66 and game:test 670/670. Real queue and prompt commands succeeded. git diff --check clean. No runtime or public changes. UI, e2e, build and generation excluded for this policy task.

raw/cli.txt, raw/game-test.txt, raw/reviewed.sha256

## Checks

- `node --test tests/game/home-field-pipeline.test.js` → raw/cli.txt
- `npm run game:test` → raw/game-test.txt
- `npm run game:home-field:generation-queue -- --id=thalla-stage1-chibi-proof` → raw/queue.txt
- `npm run game:home-field:next -- --preset=chibi-proof` → raw/prompt.txt
- `git diff --check && git diff --name-only HEAD | xargs shasum -a 256` → raw/reviewed.sha256
