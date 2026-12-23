# Full-stack — Java / Spring Boot backend (React frontend)

AUTHORED, NOT YET RUN in this build (no JVM here). Same task and six criteria as
the verified Node reference; see ../CROSS-STACK-SPEC.md.

Defects: the React client serializer over-sends every key (nulling untouched
filters); `SavedSearchStore`/`SavedSearchController` ignore `expectedVersion`, do
no key/type validation, and keep `priceMax` as received (no Integer coercion).
