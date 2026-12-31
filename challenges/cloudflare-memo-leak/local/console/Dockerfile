FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e
WORKDIR /app
COPY --chown=node:node server.mjs ./
COPY --chown=node:node cloudflare/ cloudflare/
COPY --chown=node:node problem/ problem/
RUN mkdir /history && chown node:node /history
USER node
CMD ["node", "server.mjs"]
