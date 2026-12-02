from fastapi import APIRouter

from app.api.v1 import (
    action_items,
    auth,
    chat,
    decisions,
    exports,
    jobs,
    meetings,
    search,
    summaries,
    transcripts,
    users,
    voice,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(meetings.router)
api_router.include_router(transcripts.router)
api_router.include_router(summaries.router)
api_router.include_router(action_items.router)
api_router.include_router(decisions.router)
api_router.include_router(chat.router)
api_router.include_router(voice.router)
api_router.include_router(search.router)
api_router.include_router(jobs.router)
api_router.include_router(exports.router)

