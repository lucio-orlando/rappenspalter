# Everything a server needs, built from this folder. Used by compose.yaml next to it.
# Every image is named by its content, so that a server never runs something nobody has tested.
# Newer ones come as a change to these lines, see "Security updates" in docs/server.md.
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS node
FROM caddy:2-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0 AS caddy
FROM postgres:19-alpine@sha256:6b82e2d3451fb17269ec8993e3aaad8e02f8d729c8c207a0a3cb83a3e938b6b8 AS postgres

FROM node AS base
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

FROM node AS api
ENV NODE_ENV=production
WORKDIR /app
COPY --from=packages /app ./
COPY --from=build /app/packages/core/dist packages/core/dist
COPY --from=build /app/apps/api/dist apps/api/dist
USER node
WORKDIR /app/apps/api
CMD ["node", "--enable-source-maps", "dist/main.js"]

FROM caddy AS web
COPY server/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/apps/web/dist /srv

FROM postgres AS db

FROM postgres AS backup
RUN apk add --no-cache age
COPY server/backup.sh /usr/local/bin/backup
ENTRYPOINT ["/bin/sh", "/usr/local/bin/backup"]
