# Everything a server needs, built from this folder. Used by compose.yaml next to it.
FROM node:24-alpine AS base
RUN apk add --no-cache openssl && npm install -g pnpm@12.30.1
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/core/package.json packages/core/

# Also runs the migrations, because that needs the Prisma command line.
FROM base AS build
RUN pnpm install --frozen-lockfile
COPY . .
RUN node scripts/build.mjs

FROM base AS packages
RUN pnpm install --frozen-lockfile --prod --filter "@rappen/api..."

FROM node:24-alpine AS api
ENV NODE_ENV=production
WORKDIR /app
COPY --from=packages /app ./
COPY --from=build /app/packages/core/dist packages/core/dist
COPY --from=build /app/apps/api/dist apps/api/dist
USER node
WORKDIR /app/apps/api
CMD ["node", "--enable-source-maps", "dist/main.js"]

FROM caddy:2-alpine AS web
COPY server/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/apps/web/dist /srv

# Its scripts are inside, because the rights of files on the server differ from place to place.
FROM postgres:18-alpine AS db
COPY --chmod=755 server/db/10-app-role.sh /docker-entrypoint-initdb.d/10-app-role.sh
COPY --chmod=755 server/db/grants.sh /usr/local/bin/grants

FROM postgres:18-alpine AS backup
RUN apk add --no-cache age
COPY server/backup.sh /usr/local/bin/backup
ENTRYPOINT ["/bin/sh", "/usr/local/bin/backup"]
