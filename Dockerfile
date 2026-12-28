FROM node:22-bookworm-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 MYSQL_TLS_REQUIRED=true
WORKDIR /app/backend
COPY backend/package*.json ./
COPY backend/auth/package.json ./auth/
COPY backend/operations/package.json ./operations/
RUN npm ci --omit=dev --no-audit --no-fund
COPY --chown=node:node backend/ ./
COPY --chown=node:node docs/ /app/docs/
RUN mkdir -p operations/uploads && chown node:node . operations/uploads
USER node
EXPOSE 3000
# Use an already migrated database. Never run DDL on container restarts.
CMD ["node", "src/server.js"]
