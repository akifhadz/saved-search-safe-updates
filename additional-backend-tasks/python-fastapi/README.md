# Full-stack — Python / FastAPI backend (React frontend)

AUTHORED, NOT YET RUN in this build (no Python-web run performed here). Same task
and six criteria as the verified Node reference; see ../CROSS-STACK-SPEC.md.

Defects: `app/client.py` over-sends keys (deletes untouched filters);
`app/store.py` + `app/main.py` ignore `expectedVersion`, do no validation, and
store `priceMax` as the received value without integer coercion.