"""FastAPI saved-search API. Shipped version — defects intact.
   Run: uvicorn app.main:app --reload"""
from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse
from .store import SavedSearchStore

app = FastAPI()
store = SavedSearchStore()

@app.get("/api/saved-searches/{sid}")
def get(sid: str):
    s = store.get(sid)
    return s if s else JSONResponse({"error": "not_found"}, status_code=404)

@app.patch("/api/saved-searches/{sid}")
async def patch(sid: str, request: Request):
    body = await request.json()
    # ignores expectedVersion; treats the whole body.filters as the patch
    s = store.patch(sid, body.get("filters", body))
    return s if s else JSONResponse({"error": "not_found"}, status_code=404)
