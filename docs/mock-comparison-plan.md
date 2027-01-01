# On-demand comparison for mocks and Mushroom Battles

Goal · Inspect changes without accumulating reference, actual and diff images.
[App Master #10](https://github.com/MicrowaveDev/app-master/issues/10) · [Mushroom #25](https://github.com/MicrowaveDev/mushroom-master/issues/25)

## Starting point and boundaries

Hub main 332617c, app-master main 298f2c5 clean, mushroom-master main 86ceb429
with unrelated untracked base-8-trees and base-8a, core acbe60ef. Preserve all
other hub changes. Node 22. App Master examples/compare has its own Playwright
and sharp. Its CLI writes all three PNGs even on a match, and check.js leaves
six runs. [Evidence retention](evidence-retention-plan.md) already manages
Mushroom screenshots. Review Studio handles live variants of one preview.

One implementation session, sequential A then B. Coordinator owns this plan,
integration review and hub pointers. Work from the hub root in existing
checkouts. No Studio rewrite, new server, automatic Git checkout, database,
runtime dependency, game change, cleanup of old captures or change to retention.
No owner approval. Do not publish npm. Use synthetic data only.

## A · App Master, implementation session

Extend examples/compare and its guidance. Reuse compare.js and current offline
capture safeguards. Share a small Node entry for a single pair of PNG buffers
with the Mushroom caller. Keep the public package dependency-free. Default
check prints a compact summary to stdout with no result files or directories.
Keep exit codes 0 identical, 1 difference or capture failure, 2 invalid setup.
Distinguish size, missing inputs and errors. Avoid printing fixtures or secrets.
Review on request shows the selected pair together, no persistent output.
Use existing browser tooling. Explicit export writes selected artifacts to a
fresh destination, never overwrites. Document the change to CLI output.
Run root npm test and npm pack --dry-run, examples/compare npm run check
with real Chromium. Cover repeated match, difference, size, missing, failure,
export conflict and cleanup. Tests clean their own output. Commit and push
app-master main first. Return checks and SHA.

## B · Mushroom Battles, implementation session after A

Add a small development command with docs, focused tests and script registry.
Use the hub sibling example as a documented dev prerequisite with a clear
setup error when missing. No production imports. Select one screenshot pair
from two completed managed runs via IDs and a unique scene selector per side.
Read verified manifest entries and corresponding JSON, check viewport and
scene compatibility, report revisions and diagnostics. Reject ambiguous,
corrupt, expired, missing, untrusted or linked inputs. Leave originals,
pins, decisions and cleanup state untouched. Use A for check, review and
explicit export. No matching by directory order or bulk copying.

Document runnable focused recipes for workshop, Home Field and battle
using existing Playwright specs. Record product and core SHAs, synthetic
fixture or seed, language, viewport, browser and stable scene or motion phase.
Use normal capture retention. Do not pin routine comparisons. Explain that
reproduction depends on available inputs and rendering conditions. Show
how to recapture an expired input. Keep final acceptance separate.

Verify synthetic positive and negative cases, no writes on repeated check,
one real local game pair through the command, and browser review. Check
scripts:docs:check, evidence retention and relevant game tests. Record
full test results and any unrelated failures. Commit and push Mushroom main.

## C · Coordinator

Independent diff review after implementation. Check the three recipes,
observable zero-output behavior, failure controls, review and export,
cleanup and remaining processes. Record results here and update only both
verified gitlinks on hub main. Follow the hub UI guide and App Master
playbooks/ui-design-review.md for review of the side-by-side flow.

## Execution

Plan reviewed by plan_app and plan_game. No outstanding owner choices.
The following constraints apply to A and B.

- Preserve URL and demo calls and exit codes. Replace the final path with
  one JSON summary line. Avoid raw page errors, URL queries and fixture values.
  For review/export select one case and viewport. Show labelled A/B at the
  same scale outside product UI, mark size mismatch, close on Escape or window
  close. Use a local image-only browser page. Keep existing destinations
  untouched, clean only owned temporary files on failure.
- Use passed, closed runs with a matching manifest seal, exact 32-hex IDs,
  unique PNG and sidecar, matching names, descriptions and viewports.
  Verify hashes on the bytes consumed. Reject path escapes and retries with
  duplicate matches. Hold no locks during review. A pixel change alone does
  not diagnose a regression. Record unknown environment fields as unknown.
- Only comparison is file-free. New captures use the normal 24-hour default
  run. Use the configured Playwright CLI with --grep and --retries=0, no
  reporter or output override. Check these candidate recipes against code:
  home-field-workshop / H9 tutorial buy / selection.png, home-field-estate /
  walk to the estate and back at 348 / 348-start.png, home-field-arena /
  ARENA-1 seed-0 scene / duel-375.png. Verify all three on real runs.
- Shared workspace /Users/microwavedev/workspace/microwave-hub. One writer
  per file. Coordinator records outcomes below.
