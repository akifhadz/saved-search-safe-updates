# Full-stack — PHP / Laravel backend (React frontend)

AUTHORED, NOT YET RUN in this build (no PHP here). Same task and six criteria as
the verified Node reference; see ../CROSS-STACK-SPEC.md.

Defects: `resources/js/buildSavedSearchPatch.js` over-sends keys; the store +
controller ignore `expectedVersion`, do no validation, and keep `priceMax` as the
received string.
