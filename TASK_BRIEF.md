# Full-stack take-home: the saved search that loses filters

**Time-box: 4–5 focused hours, self-paced over 2–3 days.** Use whatever AI
tooling you normally use; we assess how you direct and verify it.

## The situation
You inherited a saved-search app — a React frontend and a Node API. Editing one
filter removes filters the user never touched (INC-702). There is also a quieter
report of two editors clobbering each other with no error. The shipped tests are
green. Read `docs/incident.md` and `docs/api-contract.md` first.

Run `npm test` (green, and misleading) and `npm run verify` (0/3 on the starter).

## What you deliver
Make the update contract correct and safe across the client/API boundary, and
leave behind the check that would have caught this class.

| | Criterion (each checked by `npm run verify`) |
|---|---|
| **B1** | Editing one filter preserves the filters the user did not touch. |
| **B2** | Explicitly clearing one filter removes only that filter. |
| **B3** | Two concurrent edits do not lose an update: a stale-version PATCH is rejected with 409, not silently applied. |

Also write `test/regression.test.js`: a cross-boundary check that passes against
your fix and fails against `test/reference_defect.js`, the frozen shipped code.
Drive the real client serializer against the real API — a helper tested in
isolation does not count. This test is reviewed separately and is not one of the
three checks run by `npm run verify`.

## Out of scope
No auth, no new UI framework, no unrelated features.
You may change the client, the API, the contract doc, and the tests as needed to
make the update semantics correct.

## Submit
The repo with unsquashed Git history; `npm test` + `npm run verify` output before
and after; a completed `AI_WORKFLOW.md` with a concrete caught-AI-failure and an
ownership note.
