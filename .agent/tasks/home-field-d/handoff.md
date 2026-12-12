# E1 interface from D

Development only. HomeScreen passes normalizedState and normalizedText to HomeField. B's field-ready callback runs with the Phaser emitter as its context. HomeField subscribes to field-entry and unsubscribes before disposal. Pointer input remains with B. Enter/Space on the DOM portals and the direct shortcut activate immediately. A stale heroId is ignored. Journey, missing selection and limit never reach the Arena callback.

E1 may bind :perform-arena to an async HomeScreen function. It receives one of

- { type: 'start-run', heroId, mode: 'solo' }
- { type: 'resume-run', heroId, run } where run is the matching normalized activeGameRuns row.

Resolve on success and reject on failure to release the pending state and enable retry. Recheck current selection and eligibility before mutation. For resume set state.gameRun to the selected run before invoking the existing resume action. Vue $emit alone does not return its listener's promise. Keep the promise pending until the action settles. Never rely on client guards for authorization.

D provides no real action. Without the prop, development shows a localized test notice. Only the isolated home-field-test bundle reads window.fieldMock. Fresh unselected logins still go through onboarding. The no-selection test returns via history to exercise the field picker. The classic roster remains available for all other Home tools. 15-D locks both field actions while classic still allows resume. Telegram is simulated, physical device checks remain for F.
