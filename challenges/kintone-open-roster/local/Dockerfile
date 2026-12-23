# syntax=docker/dockerfile:1
FROM node:22.23.4-alpine@sha256:fe4f6d74e20370acb04ad889077d14d0f64a9c8ea6a42bc60cddf1e844699914 AS base
ENV NODE_ENV=production
WORKDIR /app

# What the participant's browser talks to: the page and a forwarder. No seed, no login, no verdict.
FROM base AS web
COPY web/ ./
USER node
EXPOSE 8080
CMD ["node", "server.mjs"]

# The authority: prepares the app, looks through the colleagues' logins and answers /verify.
FROM base AS desk
COPY desk/ ./
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8081 8082 8090
CMD ["node", "server.mjs"]
