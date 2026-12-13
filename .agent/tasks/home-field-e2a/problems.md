# E2a initial CHANGES · 0990066a82b087cd8fba86ecbedfcf17d9b720daa80e8500a9dc523776e08f7a
review_e2a verified 156/156. AC1, AC3–6 and AC8 passed.

- P1 AC7. Begin Arena start or resume, navigate to another screen during the flare. mountField disposal resolved the exit as success. HomeScreen and useGameRun would route to prep over the new screen. Expected the new screen to retain control. Resolve cancellation as false, check host and hero after the wait and suppress stale routing on both paths. Exercise Settings during both transitions and with a delayed start response.
- P2 AC2. Compare docs/home-field-closed-pilot.json with 15-V. The exception lacked the raw source and precise mobile and desktop evidence references. Add capture record, source hash, candidate, clean evidence, viewer and reviewed manifest hashes and check against the unchanged stride-6825060 directory.
