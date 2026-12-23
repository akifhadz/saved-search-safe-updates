# Implementation Plan: Safe Saved-Search Updates

**Requirements:** [`docs/task.md`](./task.md), `TASK_BRIEF.md`, `CROSS-STACK-SPEC.md`, [`docs/api-contract.md`](./api-contract.md), [`docs/incident.md`](./incident.md)

**Prior AI advice under review:** [`docs/ai-recommendation.md`](./ai-recommendation.md)

**Implementation branch:** `fix/safe-saved-search-updates` → PR into `main`

**Runtime:** Node 18+ (verified locally on v22.20.0), CommonJS, zero dependencies

This plan is meant to be implemented as written. Every change below names the file,
the function, the behaviour and the test that proves it. It is written for reviewers who
read the diff for correctness, security, architecture, performance, code style, testing
and process.

---

## 1. Baseline (measured on `main` @ `Initial commit`)

```
$ npm test
  ok     GET returns the seeded saved search
  ok     a full-form save updates a field
2 passing, 0 failing

$ npm run verify
  FAIL   B1  one-field edit preserves untouched filters   untouched "query" was removed; untouched "category" was removed; untouched "dateFrom" was removed; untouched "priceMax" was removed
  FAIL   B2  explicit clear removes only that filter      clearing priceMax also removed "query"; ... "category"; ... "dateFrom"; ... "dateTo"
  FAIL   B3  concurrent edits do not lose an update (409) expected one 200 and one 409, got 200 and 200 (lost update: last write silently wins); version went 1 -> 3, expected exactly one increment
RESULT: 0 / 3 criteria passing
```

Implementation step 0 saves the full raw output of both commands to paste into `AI_WORKFLOW.md`.

---

## 2. Root-cause analysis (from reading the code, not the symptoms)

| # | Defect | Location | Effect |
|---|--------|----------|--------|
| D1 | The serializer walks **every** `FILTER_KEYS` entry and sends `form[key] ?? null`. A key the user never touched becomes `null`, and the contract says `null` means **clear**. | `src/client/buildSavedSearchPatch.js:13-19` | B1/B2: untouched filters are deleted (INC-702) |
| D2 | The editor passes the **whole form** to `saveEdit`, so the serializer has no notion of "what the user changed". | `src/client/SavedSearchEditor.jsx:31`, `src/client/apiClient.js:21-29` | The UI can't express a partial edit |
| D3 | The API ignores `expectedVersion`, and `store.patch` bumps the version unconditionally. | `src/app.js:45-47`, `src/server/savedSearchStore.js:40-51` | B3: last write silently wins (the lost update) |
| D4 | `body.filters \|\| body` treats the *whole body* as the patch when `filters` is missing, so `expectedVersion` (or any other top-level key) would be written as a filter. | `src/app.js:47` | Mass assignment, junk filters |
| D5 | No validation of keys, types or values. `priceMax` is stored as whatever arrives (string, object, …). A `__proto__` key in the JSON is copied onto the filters object (`filters[key] = value` sets the prototype). | `src/server/savedSearchStore.js:44-47` | Data corruption, prototype manipulation |
| D6 | `readJson` has no size limit, no `error` listener and no content-type check. The handler has no top-level `try/catch` (a throw outside the PATCH `try` is an unhandled rejection). | `src/app.js:14-23,33-55` | Memory DoS, hung requests, process crash, internals leaking |
| D7 | The client doesn't send `expectedVersion`, doesn't URL-encode the id, and assumes every response is JSON. | `src/client/apiClient.js` | B3 can't work end to end; fragile error handling |
| D8 | The shipped tests only exercise a **full-form** save, which by construction can't reveal D1, and never exercise concurrency. | `test/given.test.js` | False green |

### Why `docs/ai-recommendation.md` is wrong
It says "regenerate the client types from OpenAPI and the filter-loss bug will resolve itself". The
types already agree: `filters: Record<string, string | number | null>` is satisfied by both the
buggy payload and the correct one. The defect is in the **semantics** (absent vs `null`), which a
type system can't express, and the type advice does nothing at all for D3 (concurrency). We reject
the recommendation. The fix is a contract-level change plus a behavioural test across the boundary
(§8.3), which is exactly what would have caught this.

---

## 3. Target contract (what we are building)

`docs/api-contract.md` already defines the core semantics correctly. The code is what's wrong. We
**extend** the doc (we don't redefine it) with the details a production API needs.

### 3.1 `GET /api/saved-searches/:id`
- `200` → `{ id, name, version, filters }`, with header `Cache-Control: no-store` (a cached GET
  would hand an editor a stale `version`).
- `404` → `{ "error": "not_found" }`.

### 3.2 `PATCH /api/saved-searches/:id`
Request: `Content-Type: application/json`, body ≤ 16 KiB:
```json
{ "expectedVersion": 3, "filters": { "dateTo": "2026-06-20", "priceMax": null } }
```

**Body shape (strict):**
- `expectedVersion`: **required**, a safe integer ≥ 1. No string coercion (`"3"` → 400).
- `filters`: **required**, a plain JSON object (not an array, not `null`).
- Any other top-level key → 400 (`name`, `version` and `id` are not writable here).

**Filter semantics:**

| In `filters` | Effect |
|---|---|
| key present with a value | set that filter |
| key present with `null` | clear only that filter (clearing a filter that isn't set is a harmless no-op) |
| key absent | unchanged |

**Filter schema** (a single source of truth, `src/shared/filterSchema.js`, §5.1):

| Key | Type | Rule |
|-----|------|------|
| `query` | string | trimmed length 1–200 |
| `category` | string | trimmed length 1–100 |
| `dateFrom` | string | `YYYY-MM-DD`, a real calendar date |
| `dateTo` | string | `YYYY-MM-DD`, a real calendar date |
| `priceMax` | integer | 0 – 1 000 000 000. A JSON number, or a canonical digit-string such as `"500"`, is normalised to the number `500` (fixes the "priceMax kept as string" defect listed in the other backend READMEs) |

- An unknown filter key → 400 (this also blocks `__proto__`, `constructor` and `prototype`).
- An empty string → 400 with the hint "use null to clear". On the wire, `""` never means clear.
- **Cross-field rule** on the *merged* result: if `dateFrom` and `dateTo` are both set,
  then `dateFrom <= dateTo` → otherwise 400. Validating the merged result (not just the patch) is the
  only way to catch a patch that is valid alone but makes the stored record invalid.

**Concurrency (optimistic locking):**
- If `expectedVersion !== stored.version` → **409** and **nothing is applied**.
- If it matches and the patch changes at least one value → apply it atomically, `version += 1`, return 200.
- If it matches and the patch changes nothing (`filters: {}`, or every value equal to the stored one) →
  200 with the current search and **no version bump** (this matches verify's "an empty patch changes
  nothing", and avoids spurious conflicts for other editors).
- A stale no-op is still 409 (the version check always comes first, so behaviour stays predictable).

**Responses** (we keep the existing snake_case string `error` style):

| Status | Body |
|--------|------|
| 200 | the updated (or unchanged) search |
| 400 | `{ "error": "invalid_patch", "details": ["filters.priceMax must be a non-negative integer", ...] }` (all problems, not just the first) / `{ "error": "invalid_json" }` |
| 404 | `{ "error": "not_found" }` |
| 409 | `{ "error": "version_conflict", "currentVersion": 4, "current": { ...search } }` |
| 413 | `{ "error": "payload_too_large" }` |
| 415 | `{ "error": "unsupported_media_type" }` |
| 500 | `{ "error": "internal_error" }` (never a message or stack) |

Why we return `current` with a 409: the UI can show what changed without an extra round-trip.
That's safe here because every caller can already GET the same resource (there is no auth, and
auth is out of scope).

Why the status is 409 and not 412/`If-Match`: the task and the contract require 409 with a body field.
We keep one mechanism and don't add ETags (that would be an unrelated feature).

**Order of checks** (deterministic): 415 → 413 → 400 `invalid_json` → 400 `invalid_patch` (body shape,
`expectedVersion` type, per-key filter rules: anything that can be judged from the request alone) → 404 →
409 (version) → 400 (the cross-field rule on the merged result) → 200. The version is checked before
the merged-result rule, so a stale client gets "reload" rather than a validation error about data it
hasn't seen.

---

## 4. Architecture

```
src/
  shared/filterSchema.js            NEW  FILTER_KEYS + per-key normalise/validate, used by client AND server
  server/savedSearchPatch.js        NEW  pure: parseUpdateRequest(body), applyFilterPatch(filters, patch), validateFilters(filters)
  server/savedSearchStore.js        MOD  update(id, expectedVersion, patch): atomic compare-and-set, result object
  app.js                            MOD  HTTP only: content-type, size limit, JSON, route → store → status mapping, 500 guard
  client/buildSavedSearchPatch.js   MOD  serializes ONLY the edited keys (optional baseline to drop no-ops)
  client/apiClient.js               MOD  sends expectedVersion, encodes id, tolerant response parsing
  client/SavedSearchEditor.jsx      MOD  tracks edits separately from server state; conflict UX
```

Principles:
- **Pure logic is separate from I/O.** The patch and validation functions are pure and unit-testable.
  The store owns state and atomicity. `app.js` owns HTTP concerns only.
- **One source of truth for filter keys and rules** (`src/shared/filterSchema.js`). Client and server
  can't drift on what a filter is. The *semantics* (absent vs null) live in the contract and are
  enforced by the cross-boundary test, which types alone can't do (§2).
- **The store's interface is DB-shaped**: `update(id, expectedVersion, patch)` maps directly onto
  `UPDATE … SET …, version = version + 1 WHERE id = ? AND version = ?` (0 rows → 409). Swapping in a
  real DB later doesn't touch the HTTP or client layers. We don't add a DB now (out of scope).
- **Frozen and out-of-scope files are untouched:** `scripts/verify.js`, `test/reference_defect.js`,
  `additional-backend-tasks/**` (the spec calls them "implementation references only"),
  `public/index.html` (no build tool, by instruction).

---

## 5. Implementation details

### 5.1 `src/shared/filterSchema.js` (new)
```js
'use strict';
const FILTER_KEYS = Object.freeze(['query', 'category', 'dateFrom', 'dateTo', 'priceMax']);
const isFilterKey = (key) => FILTER_KEYS.includes(key);       // allow-list, so no prototype keys get through
// normaliseFilterValue(key, value) -> { ok: true, value } | { ok: false, error: string }
//   value === null is handled by the caller (it means "clear"), never here.
//   query/category: typeof string, trimmed, length bounds
//   dateFrom/dateTo: /^\d{4}-\d{2}-\d{2}$/ + round-trip through Date.UTC to reject 2026-02-30
//   priceMax: Number.isSafeInteger(n) && 0 <= n <= 1e9, or /^\d{1,10}$/ string -> Number
module.exports = { FILTER_KEYS, isFilterKey, normaliseFilterValue };
```
- All the regexes are anchored and linear (no ReDoS).
- It works in both Node and a bundler (CommonJS, no Node-only APIs).

### 5.2 `src/server/savedSearchPatch.js` (new, pure)
- `parseUpdateRequest(body)` → `{ ok: true, expectedVersion, patch } | { ok: false, details: string[] }`
  - checks that `body` is a plain object, with only the `expectedVersion` and `filters` keys
  - `expectedVersion`: `Number.isSafeInteger(v) && v >= 1`
  - `filters`: plain object; for each **own** key (`Object.keys`): `isFilterKey`, then `null` stays `null`,
    otherwise `normaliseFilterValue`
  - collects **all** errors into `details`
  - returns `patch` as a fresh object built with `Object.create(null)` semantics (or a `Map`), so no
    inherited keys can appear
- `applyFilterPatch(filters, patch)` → a **new** filters object (the input is never mutated): `null` →
  `delete`, otherwise set. O(k) in the number of patch keys.
- `validateFilters(filters)` → `string[]` (the cross-field `dateFrom <= dateTo` rule), run on the merged result.
- `isSameFilters(a, b)` → used to detect a no-op (a shallow compare is enough, because values are primitives).

### 5.3 `src/server/savedSearchStore.js` (modified)
```js
/**
 * Compare-and-set. Synchronous on purpose: Node runs this on one thread, so
 * the version check and the write can't interleave with another request.
 * Never put an await between the check and the write.
 */
update(id, expectedVersion, patch) {
  if (id !== search.id) return { status: 'not_found' };
  if (expectedVersion !== search.version) return { status: 'conflict', current: structuredClone(search) };
  const filters = applyFilterPatch(search.filters, patch);
  const problems = validateFilters(filters);
  if (problems.length) return { status: 'invalid', details: problems };
  if (isSameFilters(filters, search.filters)) return { status: 'ok', search: structuredClone(search) };
  search = { ...search, filters, version: search.version + 1 };
  return { status: 'ok', search: structuredClone(search) };
}
```
- `get` keeps returning a clone. `_reset` stays (verify and the tests may rely on it).
- The old `patch(id, patch)` method is **removed**, not kept alongside. One write path means no
  unversioned back door.

### 5.4 `src/app.js` (modified)
- `readJson(request, { limit = 16 * 1024 })`:
  - accumulates `Buffer` chunks and counts bytes. Over the limit → stop buffering and reject with a
    `PayloadTooLarge` error. The handler writes the 413 with `Connection: close` and then lets the
    socket close; it doesn't call `request.destroy()` before responding, so the client actually receives the 413
  - `request.on('error', reject)`
  - an empty body → `{}` is **no longer** a valid default for PATCH (it becomes 400 through shape validation)
- PATCH flow: `Content-Type` must start with `application/json` (415) → `readJson` (413 / 400
  `invalid_json`) → `parseUpdateRequest` (400) → `store.update` → map `not_found`→404,
  `conflict`→409, `invalid`→400, `ok`→200.
  - **Order matters for 404 vs 400:** follow §3.2. For an unknown id with a valid body, return 404.
- A top-level `try/catch` around the whole handler → `500 { error: 'internal_error' }`. The real
  error is written to `console.error` (server-side only, and without the request body, because filter
  values are user data).
- `sendJson` adds `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`, and uses
  `application/json; charset=utf-8`.
- `decodeURIComponent` on the id segment inside a `try` (a malformed `%` sequence → 404, not a crash).
- `server._store = store` is kept (the comment says verification resets through it).
- The header comment is updated to describe the real contract, and the "This is the shipped server. It
  has defects." note is removed.

### 5.5 `src/client/buildSavedSearchPatch.js` (modified)
```js
/**
 * Build the `filters` body for PATCH from the user's EDITS. Not the whole form.
 *   edits:    only the keys the user touched; null or '' = the user cleared it
 *   baseline: optional, the filters as last read from the server; an edit equal to
 *             the baseline is dropped (so changing a value and back doesn't create a write)
 * An absent key means "leave unchanged", so untouched filters are never sent.
 */
function buildSavedSearchPatch(edits, baseline) { ... }
```
- Iterates `Object.keys(edits)` filtered by `isFilterKey` (unknown keys are dropped on the client too).
- `''`/`undefined`/`null` → `null` (an explicit clear). Strings are trimmed.
- `priceMax`: a numeric string from an `<input>` becomes a `Number` (a non-numeric string is sent as
  is, and the server rejects it with a readable 400; we don't silently drop the user's input).
- If `baseline` is given and the normalised value equals `baseline[key]` (or both are absent/null) → omitted.
- Compatible with verify's calls: `buildSavedSearchPatch({ dateTo: '2026-06-20' })` → `{ dateTo: '2026-06-20' }`,
  and `buildSavedSearchPatch({ priceMax: null })` → `{ priceMax: null }`.
- It keeps exporting `FILTER_KEYS` (re-exported from the shared schema), so existing imports still work.

### 5.6 `src/client/apiClient.js` (modified)
- `getSavedSearch(baseUrl, id)`: `encodeURIComponent(id)`. It throws a typed error with `status`.
- `saveEdit(baseUrl, id, { edits, expectedVersion, baseline })` → `{ status, body }`:
  - builds `filters` with `buildSavedSearchPatch(edits, baseline)` and sends `{ expectedVersion, filters }`
  - parses the response JSON defensively (a non-JSON body → `body = null`)
  - returns a 409 as data (`{ status: 409, body }`), not as an exception. A conflict is an expected
    outcome the UI handles.
- **No automatic retry** on 409. Retrying with the new version would silently turn optimistic
  locking back into last-write-wins.

### 5.7 `src/client/SavedSearchEditor.jsx` (modified)
State:
- `search`: the last server snapshot (it carries `version`)
- `edits`: `{ [key]: value | null }`, only the fields the user touched
- `phase`: `'loading' | 'idle' | 'saving' | 'conflict' | 'error'`
- `conflict`: the server's `current` on a 409

Behaviour:
- Input value = `key in edits ? edits[key] ?? '' : search.filters[key] ?? ''`.
- `onChange` → `setEdits(e => ({ ...e, [key]: value }))`. The "Clear price cap" button → `edits.priceMax = null`.
- **Save** → `saveEdit(baseUrl, id, { edits, expectedVersion: search.version, baseline: search.filters })`:
  - 200 → `search = body`, `edits = {}`, status "Saved."
  - 409 → `phase = 'conflict'`, keep `edits`, store `body.current`. Show a `role="alert"`: "Someone else
    changed this search. Your edits are kept: review the latest version and save again." Offer
    **"Load latest and keep my edits"** (`search = current`; the edits now apply on top of the new
    version, and the user decides whether to save again) and **"Discard my edits"**.
  - 400 → show `details` joined. Keep the edits.
  - a network error → "Could not reach the server". Keep the edits.
- Save is disabled while `saving` (no double submit, which would self-conflict) and when the patch is empty.
- Loading uses a `cancelled` flag in the `useEffect` cleanup (no state update after unmount, and no stale
  response when `id` changes). A load failure shows an error instead of "Loading…" forever.
- Inputs get `name` and `htmlFor`/`id` pairs (a11y). `priceMax` uses `type="number" min="0" step="1"`,
  and the dates use `type="date"`. All values are rendered as React text (no `dangerouslySetInnerHTML`).
- It keeps the existing ESM/JSX style and minimal markup. No styling work, and no new libraries.

---

## 6. Security review

| Threat | Vector | Mitigation | Test |
|--------|--------|-----------|------|
| Lost update (integrity) | concurrent PATCHes | required `expectedVersion` + a synchronous CAS + 409 | C1–C3, regression R3 |
| Silent data loss | the client over-sends `null` | the client sends only edits; the server treats absent as unchanged | B1/B2, regression R1/R2 |
| Mass assignment | `body.filters \|\| body`, top-level `version`/`name` | strict body shape; `version` is only *compared*, never written from input | V4 |
| Prototype pollution or manipulation | a `{"__proto__": …}` filter key | an allow-list of filter keys and own-key iteration only; the patch is built without a prototype | S1 |
| Type confusion | `priceMax: "abc"`, `expectedVersion: "1"`, objects as values | strict per-key validation, no coercion except canonical digit strings for `priceMax` | V1–V3 |
| Memory or slowloris-style DoS | a huge body | a 16 KiB cap → 413; `error` listener; bounded field lengths | E3 |
| Crash or unhandled rejection | an unexpected throw | a top-level `try/catch` → 500 | E5 |
| Information leakage | `error.message` echoed back | fixed error codes; details are only our own validation messages; 500s are generic; no body in logs | E5 |
| Malformed URL | `%E0%A4%A` in the id | `decodeURIComponent` in a `try` → 404 | E4 |
| Stale caches | an intermediary caching GET | `Cache-Control: no-store` | G2 |
| MIME sniffing | the browser interpreting JSON as HTML | `X-Content-Type-Options: nosniff` | G2 |
| XSS | filter values in the UI | React text rendering only | review |
| ReDoS | user strings through regex | only anchored, fixed-width regexes | review |
| Supply chain | new packages | **zero dependencies added** | `package.json` diff |

Out of scope by instruction: authentication and authorization. The contract states that the `current`
body on a 409 and GET exposure assume the existing no-auth model.

---

## 7. Performance review
- Patch, merge and validation are O(k) (at most 5 keys). The no-op check is O(5). `structuredClone`
  of one small record is negligible.
- No lock or `await` is held between the check and the write. The CAS is synchronous, so there's zero
  contention cost, and a per-id mutex isn't needed with an in-memory synchronous store. If the store ever
  becomes async, the atomicity moves into the DB's conditional UPDATE (§4), not an app-level lock.
- Payloads shrink: one edited field sends one key, not five.
- Client: the patch is computed only on save and on render to decide whether Save is enabled (trivial cost,
  so no memoisation needed).
- The body is size-capped before `JSON.parse`, so a large input can't cost unbounded CPU or memory.

---

## 8. Testing strategy

The repo's test style is plain Node scripts with a tiny `test()` runner and `node:assert` (no
framework). We **keep that style** and factor the shared bits (`withApp`, `test`, the summary or exit
code) into `test/helpers.js`. `given.test.js` is refactored to use them without changing what it asserts
(except the change explained in 8.1). Every test spins up its own app on port `0`, so tests share no
state and need no sleeps.

`package.json`:
```json
"test": "node test/given.test.js && node test/unit.test.js && node test/api.test.js && node test/regression.test.js",
"verify": "node scripts/verify.js"
```

### 8.1 `test/given.test.js` (minimal, justified change)
"a full-form save updates a field" sends `{ filters }` **without `expectedVersion`**. With the version
now required, it would get 400. We update it to read the version first and send
`{ expectedVersion, filters }`. The assertion stays the same. This is a legitimate test update
(the task allows "tests as needed"), and the reason goes in the commit message and `AI_WORKFLOW.md`. We
deliberately **don't** make the version optional to keep the old test green, because an optional
version makes lost-update protection opt-in, which brings back B3 for any client that forgets it.

### 8.2 `test/unit.test.js` (pure modules)
| ID | Subject | Case |
|----|---------|------|
| U1 | `buildSavedSearchPatch` | `{dateTo}` → only `dateTo` (no other keys at all) |
| U2 | | `{priceMax:null}` and `{priceMax:''}` → `{priceMax:null}` |
| U3 | | `{}` → `{}`; unknown keys dropped; `__proto__` dropped |
| U4 | | baseline: an edit equal to the baseline is omitted; `"500"` vs baseline `500` is omitted |
| U5 | | `priceMax: "750"` → `750` (number) |
| U6 | `parseUpdateRequest` | a valid body → a normalised patch |
| U7 | | missing, `0`, `-1`, `1.5`, `"1"` or `null` as `expectedVersion` → error |
| U8 | | `filters` missing, an array or `null` → error; an extra top-level key → error |
| U9 | | an unknown key, `__proto__`, `constructor` → error; `({}).polluted === undefined` afterwards |
| U10 | | bad types: `priceMax:"abc"`, `-1`, `1.5`, `{}`; `query:""`; `dateTo:"2026-02-30"`, `"20260620"` → errors, **all** collected |
| U11 | `applyFilterPatch` | sets and clears; absent keys unchanged; the input is frozen and not mutated |
| U12 | `validateFilters` | `dateFrom > dateTo` → error; only one date set → ok |

### 8.3 `test/api.test.js` (the real HTTP server)
| ID | Case |
|----|------|
| A1 | one-field PATCH → 200, the other 4 filters deep-equal to before, version + 1 |
| A2 | `priceMax:null` → only `priceMax` removed, version + 1 |
| A3 | `filters:{}` → 200, unchanged, **no** version bump; setting the same value → no bump |
| A4 | clearing an already-absent filter → 200, no bump |
| C1 | sequential: v1 → 200 (v2); a second PATCH with v1 → **409**, `currentVersion:2`, `current` equals the stored state, and the store is unchanged by the loser |
| C2 | **truly parallel:** `Promise.all` of 10 PATCHes with the same version and different values → exactly one 200 and nine 409, the final version is v+1, and the final value equals the winner's response |
| C3 | a stale no-op (`filters:{}` with an old version) → 409 |
| V1 | `expectedVersion` missing → 400 `invalid_patch` |
| V2 | `priceMax:"abc"` → 400 with the detail; the store is unchanged (version too) |
| V3 | a patch that makes `dateFrom > dateTo` on the merged result → 400, store unchanged |
| V4 | a body with `version: 99` or a `name` → 400; a body with no `filters` (the old `body.filters \|\| body` path) → 400 |
| S1 | `{"filters":{"__proto__":{"x":1}}}` as raw JSON → 400; GET afterwards is unchanged |
| E1 | unknown id → 404 (for both GET and a valid PATCH) |
| E2 | invalid JSON → 400 `invalid_json`; a non-JSON content type → 415 |
| E3 | a 20 KiB body → 413 |
| E4 | a malformed percent-encoding in the id → 404, and the server stays up |
| E5 | an injected store failure (a store stub that throws, through the factory) → 500 `internal_error`, no stack in the body |
| G1 | GET includes `version` |
| G2 | GET and PATCH responses carry `Cache-Control: no-store` and `nosniff` |

E5 needs `createApp({ store } = {})` dependency injection. It's a one-line, backward-compatible change
(`createApp()` still works for verify).

### 8.4 `test/regression.test.js` (the required cross-boundary deliverable)
Its interface stays as given: `module.exports = { check }`, with
`check({ createApp, buildSavedSearchPatch }) → Promise<boolean>`, so the reviewers' harness can inject either
`src/` or `test/reference_defect.js`.

What it drives: the injected **real client serializer** produces the `filters` body, which is sent over
real HTTP (`fetch`) to the injected **real API** on an ephemeral port. It mirrors exactly what
`apiClient.saveEdit` puts on the wire (`{ expectedVersion, filters }`). It can't call `saveEdit`
itself, because that module is hard-wired to the `src/` serializer and so would never exercise the
defective one.

Scenarios (each on a fresh `createApp()`, so a failure in one doesn't mask another):

| Step | User action | Assertions |
|------|-------------|-----------|
| R1 | the user edits only `dateTo` (edits=`{dateTo}`) | 200; `dateTo` updated; `query`, `category`, `dateFrom` and `priceMax` **deep-equal to before**; version + 1 |
| R2 | the user clears only the price cap (edits=`{priceMax:null}`) | `priceMax` absent; the other 4 unchanged |
| R3 | two editors read v, both save different `category` values concurrently | one 200 and one 409; the final `category` equals the 200's value; version = v+1 |
| R4 | the loser reloads (GET), re-serialises its edit and saves with the fresh version | 200; the winner's other edits are preserved (no clobbering after a correct retry) |

- `check` catches everything and returns `false` (a defective server might return non-JSON). It never throws.
- Run directly (`node test/regression.test.js`), it calls `check` with `src/` (must be `true`) **and** with
  `test/reference_defect.js` (must be `false`), prints the failed assertions for each, and exits non-zero
  unless both hold. That proves both halves of the requirement on every `npm test`, with no manual step.
- Against the defect, R1 fails ("untouched query was removed"), R2 fails, and R3 fails (200/200). So it
  catches the client defect **and** the server defect independently. If only one side were fixed, it would
  still fail, because R1/R2 need the client fix and R3 needs the server fix.
- Header comment: what it proves, why a serializer tested in isolation (or a full-form save, like
  `given.test.js`) couldn't catch INC-702, and how to run it against the defect.

### 8.5 Quality gates
- `npm test` green, and `npm run verify` 3/3.
- Flakiness loop: `for i in $(seq 20); do npm test >/dev/null || { echo "flake on run $i"; break; }; done`.
- Frozen files: `git diff --exit-code main -- scripts/verify.js test/reference_defect.js` is empty.
- No new dependencies: `package.json` has no `dependencies` or `devDependencies`, and there's no lockfile churn.
- Run on Node 18 if it's available (`npx -y node@18` isn't allowed offline; otherwise note that it was tested on
  22 and that only Node 18 APIs are used: `fetch`, `structuredClone`).

### 8.6 Known gap (documented in the ownership note)
The JSX component isn't executed by any automated test (there's no bundler or DOM by instruction). That's
mitigated by keeping all its logic in the tested modules (`buildSavedSearchPatch`, `apiClient`), keeping
the component a thin state shell, and reviewing it by hand line by line. A production follow-up would be
a React Testing Library test once a build exists.

---

## 9. Code style and diff hygiene
- Match the existing style: `'use strict'`, CommonJS in `src/server`, `src/shared` and `src/client/*.js`,
  ESM/JSX in the `.jsx` file, 2-space indent, single quotes, semicolons, short JSDoc headers per module.
- Names say what they mean: `expectedVersion`, `applyFilterPatch`, `parseUpdateRequest`, `edits`
  vs `search`, and `version_conflict`.
- Comments explain **why** (atomicity, absent-vs-null), not what.
- No drive-by reformatting, no unrelated renames, no leftover `console.log`, no commented-out code,
  no TODOs (the regression test's `TODO` is replaced).
- Remove the "This is the shipped … It has defects" header notes in the files we fix, because they become
  false. They stay in `test/reference_defect.js` (frozen).

---

## 10. Documentation
- **`docs/api-contract.md`**: keep the existing text and add §3's details: the required `expectedVersion`,
  the strict body, the filter schema table, the cross-field rule, no-op behaviour, 409 body with `current`,
  413/415/500, the error shape, the check order, and a "client obligations" section (send only edited keys,
  send the version you read, never auto-retry on 409).
- **`README.md`**: update the layout list (new files) and the `npm test` description. Two or three lines, no rewrite.
- **`AI_WORKFLOW.md`** (fill in every template section):
  - *Tools used*: the AI assistant (Claude Code) for repo analysis, the plan, a first draft of the code and
    tests; every change reviewed by me.
  - *What I asked / got*: the key prompts (analyse the defect, plan, implement each commit).
  - *Where I intervened*: concrete decisions, for example rejecting optional `expectedVersion`, rejecting
    automatic retry on 409, keeping the regression test's `check()` interface, version-before-validation ordering.
  - *The moment the AI was wrong*: **a real one from this workflow** (keep a running log while implementing).
    Candidate already observed: the AI's first plan, written before it had seen the code, proposed a `version` body
    field, `PUT`/`If-Match` and a nested `{error:{code}}` shape, and assumed a two-argument
    snapshot/draft serializer. All of these contradicted `docs/api-contract.md` (`expectedVersion`, PATCH,
    string errors) and `scripts/verify.js` (`buildSavedSearchPatch(edits)` with one argument). It was caught by
    reading verify and the contract before writing code, and validated by verify B1–B3 passing with the
    contract's field names. Also discuss `docs/ai-recommendation.md` (§2) as the prior-advice example.
  - *How I validated*: before and after output of `npm test` and `npm run verify`; what the regression test
    asserts and the output proving it fails against `reference_defect.js`; the 20-run flakiness loop.
  - *What I didn't use AI for*: the final decisions on contract semantics, and the review of the
    concurrency reasoning and of the final diff.
  - *Ownership note*: the decisions (§3, §5); residual risk (JSX not covered automatically, in-memory
    single-process store, no auth); pre-production checks (a DB conditional update, authz on GET/409 `current`,
    metrics on the 409 rate, migrating clients that don't send `expectedVersion`); what I'd do differently.

---

## 11. Commit sequence (branch `fix/safe-saved-search-updates`, no squash, no force-push)

| # | Commit | Files | Gate after the commit |
|---|--------|-------|-----------------|
| 1 | `test: add cross-boundary regression check for saved-search updates` | `test/regression.test.js`, `test/helpers.js` | the regression test **fails on src** and fails on the defect (it documents the bug); `npm test` not yet wired |
| 2 | `feat(shared): add filter schema shared by client and API` | `src/shared/filterSchema.js` | — |
| 3 | `fix(client): send only edited filters so untouched ones are preserved` | `buildSavedSearchPatch.js` | verify B1 and B2 pass |
| 4 | `fix(api): enforce expectedVersion with atomic compare-and-set (409 on conflict)` | `savedSearchPatch.js`, `savedSearchStore.js`, `app.js`, `given.test.js` | verify 3/3, `npm test` green |
| 5 | `fix(api): validate patch shape, keys and values; harden body parsing` | `savedSearchPatch.js`, `app.js` | — |
| 6 | `fix(client): send expectedVersion and handle conflicts without losing edits` | `apiClient.js`, `SavedSearchEditor.jsx` | — |
| 7 | `test: add unit and API tests for update semantics, concurrency and validation` | `test/unit.test.js`, `test/api.test.js`, `package.json` | `npm test` runs everything, green |
| 8 | `docs: document update semantics, validation and conflict handling` | `docs/api-contract.md`, `README.md` | — |
| 9 | `docs: complete AI_WORKFLOW.md` | `AI_WORKFLOW.md` | final before/after output pasted |

Commit messages are imperative, with a body explaining *why* where it isn't obvious, and carry no AI
attribution. `npm test` and `npm run verify` are run before each push.

---

## 12. Definition of done (reviewer checklist)

**Functional**
- [ ] `npm run verify` → `3 / 3 criteria passing`
- [ ] `npm test` → green (given, unit, api, regression), 20 runs with no flake
- [ ] `node test/regression.test.js` reports `src: PASS` and `reference_defect: FAIL (as expected)`
- [ ] Manual check: a one-field edit, a clear, and two concurrent saves behave as described in §3

**Correctness and contract**
- [ ] Absent = unchanged, `null` = clear, a value = set, on both client and server
- [ ] `expectedVersion` required; a mismatch → 409 with nothing applied; a no-op doesn't bump the version
- [ ] `docs/api-contract.md` matches the code and tests exactly

**Security**: all §6 rows implemented and tested

**Architecture**: pure logic, store and HTTP are separate; one filter schema; the store API is DB-shaped

**Performance**: O(k) updates, bounded input, no lock held across `await`

**Style and hygiene**: matches the existing conventions; minimal, focused diff; no dead code

**Scope and process**
- [ ] `scripts/verify.js` and `test/reference_defect.js` byte-identical to `main`
- [ ] `additional-backend-tasks/` untouched; no auth, DB, build tool, UI framework or dependency added
- [ ] `AI_WORKFLOW.md` complete (before/after, a real caught-AI failure, ownership note)
- [ ] History intact (no squash, no force-push) and the PR description links this plan

---

## 13. Risks

| Risk | Mitigation |
|------|-----------|
| Requiring `expectedVersion` breaks unknown external clients | There are none in the repo. Documented in the contract; a production rollout would ship the client first and warn on a missing version before enforcing |
| A hidden reviewer harness calls `check()` with a differently shaped module | Use only `createApp` and `buildSavedSearchPatch` from the argument, exactly as the stub's signature declares; don't rely on `_store` (the defect app doesn't have it) |
| Stricter validation rejects data the hidden checks send | Validation accepts every shape that verify and the contract use (`dateTo` strings, `priceMax` numbers, `null`); digit-string `priceMax` is accepted and normalised |
| The JSX isn't executed in CI | §8.6: logic lives in tested modules; the component gets a manual review |
| Over-engineering inflates the diff | Each item maps to a requirement, a defect (D1–D8) or a §6 threat; nothing else gets added |
