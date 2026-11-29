# API image. Build:  docker build -t pos-api ./server
#
# Like an Android release build: only what's needed to RUN goes in
# (prod dependencies + src), no dev tools, no .env (config comes from
# environment variables at run time, so the same image runs anywhere).
FROM node:24-alpine

WORKDIR /app

# Copy package files first and install BEFORE copying the code.
# Docker caches each step: if only src/ changed, this slow npm step is reused.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src

ENV NODE_ENV=production
ENV PORT=4000
EXPOSE 4000

# don't run as root inside the container (the node image ships a "node" user)
USER node

# Docker marks the container "healthy" only when /api/health answers
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT}/api/health || exit 1

# Apply pending migrations, then start the API. migrate.js is idempotent
# (schema_migrations table), so this is safe on every restart/deploy.
# Plain `node`, not `npm start`: npm doesn't forward SIGTERM, node does.
CMD ["sh", "-c", "node src/db/migrate.js && exec node src/server.js"]
