# Saved-search full-stack starter (Node + React)

React frontend, Node (built-in `http`) API. No dependencies, no install, no
network. Node 18+.

```
npm test        # the tests that shipped — green, and misleading (read them)
npm run verify  # the acceptance gate: three binary criteria, 0/3 on the starter
```

Start with **TASK_BRIEF.md**, then **docs/incident.md** and **docs/api-contract.md**.

## Layout
```
src/app.js                        the Node API (defective)
src/server/savedSearchStore.js    in-memory store with a version field
src/client/buildSavedSearchPatch.js  turns an edit into a PATCH body (defective)
src/client/apiClient.js           the fetch client the React UI uses
src/client/SavedSearchEditor.jsx  the React edit form (candidate-facing UI)
docs/                             incident, API contract, prior AI advice
test/given.test.js                the shipped tests (green)
test/reference_defect.js          frozen copy of the shipped client+API — do not edit
test/regression.test.js           YOUR required cross-boundary regression check
scripts/verify.js                 the acceptance gate — do not edit
```
