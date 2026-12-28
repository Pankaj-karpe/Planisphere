# Architecture

## Big picture

    Browser (React + three.js)
            |
            v
    FastAPI backend  <---->  Redis (cache + Celery queue)
            |                        ^
            v                        |
    PostgreSQL (+ pgvector)     Celery worker + beat
                                     |
                                     v
                          External data (NASA, CelesTrak,
                          Open-Meteo, NOAA, arXiv)

## Key decisions

1. **Compute on request, cache by rounded location + date.** Skyfield is fast
   enough (milliseconds) that precomputing a grid of coordinates is
   unnecessary complexity.
2. **One hub table (`objects`).** Stories, logs, graph nodes, and light curves
   all point at an `object_id`.
3. **Grounded agent.** The LLM may state sky facts only if they came from a tool
   result. The UI shows the tool-call trace.
4. **Layers on the backend:** `api` (HTTP) -> `services` (logic) ->
   `repositories` (database). Logic never talks to HTTP, and SQL never lives
   in services.
5. **Heavy rendering isolated** in `frontend/src/engine/`, so feature pages
   stay simple.
6. **Build one slice at a time.** See roadmap.

## Services (docker-compose)

| Service | Role |
|---------|------|
| postgres | Main database, pgvector enabled |
| redis | Cache and Celery broker |
| backend | FastAPI API |
| worker | Celery background jobs |
| beat | Celery scheduler (run only one) |
| frontend | React app |