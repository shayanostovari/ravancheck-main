ARG NODE_BASE_IMAGE=public.ecr.aws/docker/library/node:26.15.1-bookworm-slim
FROM ${NODE_BASE_IMAGE} AS build
WORKDIR /app
ARG VITE_SITE_URL=https://ravancheck.ir
ARG BUN_VERSION=1.4.5
RUN npm install --global "bun@${BUN_VERSION}"
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
ENV NODE_ENV=production \
    VITE_PREVIEW_MODE=false \
    VITE_SITE_URL=${VITE_SITE_URL} \
    VITE_CLINIC_PREVIEW=false \
    VITE_RUNNER_PREVIEW=false \
    VITE_DASHBOARD_PREVIEW=false \
    VITE_SUBSCRIPTION_PREVIEW=false \
    VITE_SUPPORT_PREVIEW=false \
    VITE_ACCOUNT_PREVIEW=false \
    RAVANCHECK_NITRO_PRESET=node-server
RUN bun run build

FROM ${NODE_BASE_IMAGE} AS runtime
ENV NODE_ENV=production NITRO_HOST=0.0.0.0 NITRO_PORT=3000
WORKDIR /app
RUN groupadd --system app && useradd --system --gid app --home-dir /app app
COPY --from=build --chown=app:app /app/.output ./.output
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", ".output/server/index.mjs"]
