# syntax=docker/dockerfile:1
# Three stages: install -> (dev | build) -> tiny nginx image that serves the result.

FROM node:20-alpine AS base
WORKDIR /app
COPY package.json package-lock.json ./
# npm ci = exactly what the lockfile says. --ignore-scripts = no dependency may
# run code during install (a common supply-chain attack route).
RUN npm ci --ignore-scripts

# Dev stage: used by docker-compose.dev.yml (source is bind-mounted over /app).
FROM base AS dev
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "3000"]

FROM base AS build
COPY . .
RUN npm run build

# Runtime: nginx that runs as a non-root user (listens on 8080, not 80).
# No Node, no source code, no node_modules in the final image.
FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080