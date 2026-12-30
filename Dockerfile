# LoopBot's image. install.sh runs it; to build it yourself: docker build -t loopbot .
FROM node:22.23.3-bookworm-slim AS builder
WORKDIR /app
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable pnpm
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN ./node_modules/.bin/loopzero build

# Each bot has a computer in a container of its own, which the app starts with this client.
FROM docker:29-cli AS docker

FROM node:22.23.3-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git python3 tini \
  && rm -rf /var/lib/apt/lists/*
COPY --from=docker /usr/local/bin/docker /usr/local/bin/docker
COPY --from=docker /usr/local/libexec/docker/cli-plugins/docker-buildx /usr/local/libexec/docker/cli-plugins/docker-buildx
WORKDIR /app
COPY --from=builder /app ./
# install.sh sets HOME to the data folder, runs this as the person who installed it, and mounts the
# folder at the path it has on the host, which is where Docker looks for a bot's browser profile.
ENV NODE_ENV=production HOST=127.0.0.1 PORT=3000
ENTRYPOINT ["tini", "--"]
CMD ["./start.sh"]
