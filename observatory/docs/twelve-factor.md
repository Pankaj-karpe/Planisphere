# Twelve-factor checklist (what each factor means here)

| Factor | Observatory |
|---|---|
| Codebase | One monorepo, many deploys (dev, prod) from the same images. |
| Dependencies | Pinned in requirements/ and package-lock.json; installed in the image build only. |
| Config | Everything from environment variables (app/config.py). Missing or unsafe values stop the app at start-up. |
| Backing services | Postgres, Redis and the LLM are URLs in env vars; swapping Cloud SQL for a local DB changes no code. |
| Build, release, run | CI builds an immutable image; the release is image + config; nothing is edited in a running container. |
| Processes | API and workers are stateless; shared state is in Postgres/Redis. |
| Port binding | The API binds 8000, metrics 9102, the web server 8080. |
| Concurrency | Scale by adding pods (more API replicas; KEDA scales workers). Beat stays at exactly 1. |
| Disposability | Fast start; SIGTERM = finish in-flight requests (20 s) then exit. Celery uses acks_late, so a killed task is retried. |
| Dev/prod parity | Same images and same Postgres/Redis versions locally and in the cluster. |
| Logs | JSON to stdout, one line per event, with a request ID. The platform collects them (Loki, Phase C). |
| Admin processes | Migrations and seed scripts run as one-off containers/Jobs, never inside the API start-up. |