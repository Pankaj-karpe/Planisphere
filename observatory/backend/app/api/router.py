"""Mounts every v1 router under /api/v1."""

from fastapi import APIRouter

from app.api.v1 import agent, auth, events, graph, health, logs, objects, sky, stories, users

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health.router, prefix="/health", tags=["health"])
api_router.include_router(sky.router, prefix="/sky", tags=["sky"])
api_router.include_router(objects.router, prefix="/objects", tags=["objects"])
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(users.router, prefix="/users", tags=["users"])
api_router.include_router(agent.router, prefix="/agent", tags=["agent"])
api_router.include_router(graph.router, prefix="/graph", tags=["graph"])
api_router.include_router(stories.router, prefix="/stories", tags=["stories"])
api_router.include_router(events.router, prefix="/events", tags=["events"])
api_router.include_router(logs.router, prefix="/logs", tags=["notebook"])
api_router.include_router(logs.equipment_router, prefix="/equipment", tags=["notebook"])
