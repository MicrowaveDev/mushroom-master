# Verification

- AC1 and AC2. Run `node --test tests/game/home-field-pipeline.test.js tests/game/home-base-forest-edge-art.test.js`. [Results](raw/tests.txt) cover all six rendered briefs, the Thalla queue, missing and malformed inputs, hash substitution, cell sizes and the actual pilot rejected by the preview CLI.
- AC2. [Local selection check](raw/selection.txt) records the verified C hash and frame geometry. The standalone preview command uses the same loader as Forest Edge. The PNG is local and can be restored using [the Forest Edge instructions](../../../docs/home-base-forest-edge-art.md).
- AC3. [Catalog and pilot checks](raw/regression.txt) exercise the existing aliases and pilot registry.

These checks verify the assets and prompt text. A visual assessment still requires the separate rendered preview at the intended size.
