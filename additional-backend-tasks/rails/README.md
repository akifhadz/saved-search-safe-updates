# Full-stack  — Ruby on Rails backend (React frontend)

AUTHORED, NOT YET RUN in this build (no Ruby here). Same task and six criteria as
the verified Node reference; see ../CROSS-STACK-SPEC.md.

Defects: `app/javascript/buildSavedSearchPatch.js` over-sends keys;
`SavedSearchStore` + `SavedSearchesController` ignore `expectedVersion`, do no
validation, and keep `priceMax` as the received string.
