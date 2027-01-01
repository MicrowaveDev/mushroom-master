# Local Mushroom art versions

Run from the Git root with Python 3.9+ on POSIX and the usual installed game dependencies.

## Find a version

```sh
npm run assets:status -- --id spore_needle
npm run --silent assets:status
```

The first command filters the attempt and asset lists while keeping global counts. The second prints JSON for all IDs. Read `attempts` first for managed draft and archive directories, pins and interrupted work. Legacy directories contribute to totals without assigning an ID by guesswork.

Each regular file under `.agent` and `web/public` contributes its logical byte length once per path. Links and special files appear in `skipped`. Categories are descriptive. Production files, known sources, accepted candidate roots, raw workspaces and pinned paths take priority. QA includes managed runs and PNGs identified by matching screenshot and viewport sidecars. Other processed, review and candidate files are drafts unless archived. Unknown files stay in place. [QA retention](evidence-retention-plan.md) remains separate.

`current` counts approved metadata entries. Read `output` and `sourceCheck` on each row for missing files and digest mismatches. An unverified source may be a conventional local raw path without a recorded hash. Artifact Git restores use the recorded commit and original source ID. Home Field requires a matching accepted review. Corven's south panel is distinct from the registry sheet. Closed-pilot Thalla has a separate consumer and review. A current row never authorizes removal by itself.

## Make a disposable fitted artifact PNG

For a new native-alpha export, preserve the original at
`.agent/artifact-image-workspace/raw/<id>/<attempt>.source.png`.
Choose a fresh lowercase attempt name using letters, digits and internal hyphens. Keep the prompt and any evidence outside the disposable directory. For example, with a large transparent export at `$HOME/Downloads/spore_needle.source.png`:

```sh
mkdir -p .agent/artifact-image-workspace/raw/spore_needle
cp -n "$HOME/Downloads/spore_needle.source.png" .agent/artifact-image-workspace/raw/spore_needle/r01.source.png
npm run assets:draft -- artifact spore_needle r01
npm run assets:status -- --id spore_needle
```

The command runs the native-alpha check and the same fit as `npm run game:artifacts:produce -- --fit spore_needle`. It creates only
`.agent/artifact-image-workspace/processed/drafts/spore_needle/r01/spore_needle.r01.fit.png`.
It refuses to reuse an attempt. Do not copy legacy trees here. Existing producers, promotion, review and production metadata stay unchanged. For durable comparisons and downstream use, preserve the required material separately and pin the attempt with a `.keep` file in its directory or an ancestor. Never retire an attempt used externally, through dynamic paths, or by another project.

## Retire and clean up

Only after explicit sign-off that the attempt is superseded and no longer used, confirm the approved replacement in status. Then run:

```sh
npm run assets:retire -- artifact spore_needle r01
npm run assets:cleanup -- --dry-run
```

Retirement creates a local SHA-256 sealed `retired-*.json` beside the PNG. The archive is logical. No files move at retirement. The record binds the current approval and PNG digest, original and fitted file fingerprints and retirement time. Only this one-file artifact layout is supported. Season, Home Field, historic archives and ordinary candidate batches are inventory only.

After 14 full days from retirement, run the dry run again. Check each path, reason, byte count and the total. Supply the returned `preview` value explicitly:

```sh
npm run assets:cleanup -- --apply "$PREVIEW"
npm run assets:cleanup -- --dry-run
```

Use a quiet checkout. Commands serialize through a Git-root directory lock. Each preview and apply checks Git index and HEAD, ancestry, membership, approvals, hashes, source identity and a fresh fit. It checks incoming local symlinks and literal references to the filename, attempt directory or digest in project text, including ignored workspace files. It excludes dependencies, Git internals, common binary formats and retention records. It cannot discover outside consumers or arbitrary computed paths. A seal detects edits, it does not authenticate a local user. A changed or copied record can block cleanup. Investigate errors and preserve ambiguous files.

Apply isolates the PNG in a private directory, verifies its identity there and retains a per-file `removed.json` receipt. After interruption, inspect the folder, repeat dry run and apply its new token. A verified staged file can finish removal. An empty pending directory can finish the receipt. Conflicting or corrupt data requires manual review. Preserve both versions and avoid modifying staging or records. A successful repeat lists no removable files. No scheduled job runs this workflow.

If a write stopped partway through `removed.json`, first verify that the original fitted PNG is absent, the private `.removing-*` directory still exists and is empty, the sealed retirement record is intact and the raw source survives. Only in that state, move the incomplete receipt to a private location outside the checkout for inspection. Leave the staging directory and sealed record in place. Run `npm run assets:cleanup -- --dry-run` and check for a zero-byte receipt completion on that path before applying the new preview. Stop for manual review if any condition differs.
