# ---------- Stage 1: builder (has pip + compilers, thrown away later) ----------
FROM python:3.11-slim-bookworm AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

# Isolated virtualenv: the ONLY thing copied into the final image.
RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

WORKDIR /build
COPY requirements/ ./requirements/

# Dev tools only when INSTALL_DEV=true (docker-compose.dev.yml sets it).
ARG INSTALL_DEV=false
RUN pip install -r requirements/base.txt \
 && if [ "$INSTALL_DEV" = "true" ]; then pip install -r requirements/dev.txt; fi



# ---------- Stage 2: runtime (distroless: no shell, no package manager) ----------
FROM gcr.io/distroless/python3-debian12:nonroot AS runtime

# Make Python see the venv's packages. (Distroless has no "activate" script.)
ENV PYTHONPATH=/opt/venv/lib/python3.11/site-packages \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY --from=builder /opt/venv /opt/venv
COPY --chown=nonroot:nonroot . .

USER nonroot
EXPOSE 8000

# No curl or shell exists here, so the check runs Python directly (exec form).
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD ["python3", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health', timeout=2)"]

# Distroless's entrypoint is already `python3`, so CMD is: -m <module> <args>
CMD ["-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", \
     "--no-server-header", "--no-access-log"]