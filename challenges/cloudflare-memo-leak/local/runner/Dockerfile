FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS engine
WORKDIR /build
COPY workerd.json fetch-workerd.mjs ./
RUN --mount=type=cache,target=/root/.cache/tenka NODE_USE_ENV_PROXY=1 node fetch-workerd.mjs /build

FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e
WORKDIR /app
COPY --from=engine /build/workerd /usr/local/bin/
COPY --chown=node:node config.mjs supervisor.mjs ./
RUN mkdir /state && chown node:node /state
USER node
CMD ["node", "supervisor.mjs"]
