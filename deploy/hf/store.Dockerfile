# Rezalee website (Next.js) for a Hugging Face Docker Space. Build context: the app folder.
FROM node:22-slim

WORKDIR /srv/app
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN NODE_ENV=production npm run build

# The Space runs as user 1000 ("node" in this image); the app writes .next/cache and .data (local database fallback).
RUN mkdir -p .data && chown -R node:node /srv/app
USER node
ENV NODE_ENV=production
EXPOSE 3000
# Hugging Face uses 3000; Render and most hosts set PORT.
CMD ["sh", "-c", "npx next start -p ${PORT:-3000} -H 0.0.0.0"]
