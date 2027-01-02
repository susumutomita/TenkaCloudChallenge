FROM node:22.23.4-alpine@sha256:fe4f6d74e20370acb04ad889077d14d0f64a9c8ea6a42bc60cddf1e844699914
WORKDIR /app
COPY --chown=root:node --chmod=0440 server.mjs ./server.mjs
USER node
EXPOSE 8081
CMD ["node", "server.mjs"]
