# Full-stack single-container image (Express + React + Chromium PDF with Devanagari font)
# Works on Render Docker, Railway, Fly.io, or Oracle Cloud Always Free VPS

FROM node:20-bookworm-slim AS builder
WORKDIR /app

COPY package.json package-lock.json ./
COPY shared/package.json ./shared/
COPY server/package.json ./server/
COPY client/package.json ./client/

RUN npm ci

COPY shared ./shared
COPY server ./server
COPY client ./client

RUN npm run build

FROM node:20-bookworm-slim AS runner
WORKDIR /app

# Install system Chromium + Devanagari fonts for exact Hindi OPD/IPD PDF slips
RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    fonts-noto-core \
    fonts-dejavu-core \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV PORT=4000
ENV APP_TIMEZONE=Asia/Kolkata
ENV PDF_CHROME_EXECUTABLE_PATH=/usr/bin/chromium

COPY package.json package-lock.json ./
COPY shared/package.json ./shared/
COPY server/package.json ./server/
COPY client/package.json ./client/

RUN npm ci --omit=dev

COPY --from=builder /app/shared/dist ./shared/dist
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/server/assets ./server/assets
COPY --from=builder /app/client/dist ./client/dist

EXPOSE 4000

CMD ["node", "server/dist/index.js"]
