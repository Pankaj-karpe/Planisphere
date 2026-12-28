# syntax=docker/dockerfile:1
# Stages: base (install) -> dev (hot reload) | build (compile) -> runtime (tiny nginx).
FROM node:22-alpine AS base
WORKDIR /app
COPY package.json package-lock.json ./
# `npm ci` installs EXACTLY the lockfile; --ignore-scripts stops dependencies running code
# during install (a common supply-chain attack route).
RUN npm ci --ignore-scripts

FROM base AS dev
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "3000"]

FROM base AS build
COPY . .
RUN npm run build

# Runtime: no Node, no source code, no node_modules. nginx runs as a non-root user (UID 101),
# which is why it listens on 8080 (non-root cannot bind ports below 1024).
FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime
ENV BACKEND_URL=http://backend:8000 \
    TRUSTED_PROXY_CIDR=127.0.0.1/32
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1