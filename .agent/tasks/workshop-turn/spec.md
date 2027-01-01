# Source of truth
Owner follow-up #29. Quarter-turn the bag and all contained items together. Move each spanning item intact to Stock only on success. Keep locked bags and invalid placements safe.

[Plan](#plan) · [Proof](evidence.md)
## Plan
Single implementer, sequential because the game uses the checked-out core.
1. Reproduce the blocked turn of the loaded hook at (3,1) followed by placement at (0,4). The old snapshot placed both items in Stock.
2. Share rotation geometry between the core preview and authoritative save. Test a full cycle, seam, cancellation and redirected turn. Push a core PR.
3. Update Mushroom requirements, run the browser fixture and save evidence. Push the game and hub pointer. No live changes.
