# Observatory

A personal observatory and tutor: it tells you what's up tonight, explains why
it matters, and builds a learning path from what you actually see.

> Status: early development. See [docs/roadmap.md](docs/roadmap.md).

## Stations

| # | Station | What it does |
|---|---------|--------------|
| 1 | Tonight | Computes what's visible from your location (Skyfield) |
| 2 | Ask the Sky | Claude agent that answers only from computed tool results |
| 3 | Rabbit Hole | Knowledge graph and learning paths |
| 4 | Daily Wonder | Daily space news, rewritten and labeled |
| 5 | Field Notebook | Your observation log |
| 6 | The Lab | Learn exoplanet detection with TESS light curves |

## Tech stack

- **Backend:** FastAPI, SQLAlchemy, Alembic, Celery, Redis, PostgreSQL + pgvector
- **Sky math:** Skyfield, OpenNGC, CelesTrak, Open-Meteo, NOAA SWPC
- **AI:** Claude API with tool calling
- **Frontend:** React, TypeScript, Vite, Tailwind, three.js / react-three-fiber, Plotly

## Quick start

You need Docker Desktop and `make`.

```bash
git clone <your-repo-url>
cd observatory
make dev        # creates .env, starts Postgres + Redis
make ps         # both should show "healthy"
make psql       # open a database shell (type \q to exit)
```

Other commands: run `make help`.

## Project layout

```
observatory/
├── backend/    FastAPI app, workers, data scripts
├── frontend/   React app and 3D engine
├── docs/       architecture, data sources, labeling policy
└── .github/    CI workflows
```

## What is approximate or unvetted

This project is honest about its limits. Bortle values are approximate, the Lab
uses a curated set of stars, AI-written text is always labeled, and any
exoplanet "candidate" is unvetted. Details: [docs/labeling-policy.md](docs/labeling-policy.md).