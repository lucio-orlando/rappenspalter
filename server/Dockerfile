# Everything a server needs, built from this folder. Used by compose.yaml next to it.
# Every image is named by its content, so that a server never runs something nobody has tested.
# Newer ones come as a change to these lines, see "A new version" in docs/server-care.md.
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS node
FROM caddy:2-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0 AS caddy
FROM postgres:18-alpine@sha256:8b91ad9fee480dd9c050dd82285299bd6922db2a7cf19afb00fdb936ec561ce5 AS postgres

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
COPY server/Caddyfile server/app.caddy /etc/caddy/
COPY --from=build /app/apps/web/dist /srv

# The same two for one's own computer, see compose.yaml at the top.
FROM api AS local-api
COPY server/local/with-secrets server/local/reset-password /usr/local/bin/
ENTRYPOINT ["with-secrets"]
CMD ["node", "--enable-source-maps", "dist/main.js"]

FROM web AS local-web
COPY server/local/Caddyfile /etc/caddy/Caddyfile

FROM postgres AS db

FROM postgres AS backup
RUN apk add --no-cache age
COPY server/backup.sh /usr/local/bin/backup
ENTRYPOINT ["/bin/sh", "/usr/local/bin/backup"]
