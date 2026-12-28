# One image for all three places: this server, AWS Lambda and Amazon ECS.
FROM oven/bun:1.4.4-alpine@sha256:4cf82f5686b196504fe119db3fcd9185b191f82ece82c40680e597228ec6070a

# Lambda starts this program next to the service and hands it each call as an ordinary web
# request. The other places do not start it.
COPY --from=public.ecr.aws/awsguru/aws-lambda-adapter:1.1.0@sha256:17cfd08eff1dfea3f6a9a1e9c65fdac80aa4919b6085e746615530f43f57d2f1 /lambda-adapter /opt/extensions/lambda-adapter
ENV AWS_LWA_READINESS_CHECK_PATH=/healthz

WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production
COPY src ./src

USER bun
EXPOSE 8080
CMD ["bun", "run", "src/index.ts"]
