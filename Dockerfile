# Production Dockerfile for ieOriginalityScan (Next.js web app in ./web)
FROM node:22-slim AS base
WORKDIR /app/web

ENV ONNXRUNTIME_NODE_INSTALL=skip
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

COPY web/package.json web/package-lock.json ./
RUN npm ci --include=dev --no-audit --no-fund && npm cache clean --force

COPY web/ ./
RUN npm run build && npm prune --omit=dev

ENV NODE_ENV=production
EXPOSE 3100
ENV PORT=3100
ENV HOSTNAME=0.0.0.0

CMD ["sh", "-c", "npx next start -p ${PORT:-3100} -H 0.0.0.0"]
