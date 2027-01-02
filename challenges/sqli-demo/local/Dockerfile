# syntax=docker/dockerfile:1
#
# Deliberately vulnerable training target for TenkaCloud local play.
# The compose file binds it to 127.0.0.1 only — never expose it off loopback.
FROM node:22.23.4-alpine@sha256:fe4f6d74e20370acb04ad889077d14d0f64a9c8ea6a42bc60cddf1e844699914

WORKDIR /app
COPY --chown=root:node --chmod=0440 app/server.mjs ./server.mjs
USER node

EXPOSE 8080

# node:sqlite is behind --experimental-sqlite on Node 22.
CMD ["node", "--experimental-sqlite", "server.mjs"]
