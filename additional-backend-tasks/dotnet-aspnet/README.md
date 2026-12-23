# Full-stack C# / ASP.NET Core backend (React frontend)

AUTHORED, NOT YET RUN in this build (no .NET SDK here). Same task and six criteria
as the verified Node reference; see ../CROSS-STACK-SPEC.md.

Defects: the React client serializer over-sends keys; `Program.cs`/`SavedSearchStore`
ignore `expectedVersion`, do no key/type validation, and keep `priceMax` as a
string rather than an int.
