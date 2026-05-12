# Multi-stage build for optimal image size and security

# --- Build Stage ---
FROM node:20-alpine AS builder
WORKDIR /app

# Install dependencies needed for node-gyp or compiling native addons (if any)
RUN apk add --no-cache python3 make g++

COPY package*.json ./
RUN npm ci

# Copy the rest of the source
COPY . .

# Prune devDependencies
RUN npm prune --production

# --- Production Stage ---
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

# Copy built artifacts from builder
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/backend ./backend
COPY --from=builder /app/frontend ./frontend
COPY --from=builder /app/database ./database

# Create upload directories and set permissions
RUN mkdir -p backend/uploads/documents \
             backend/uploads/photos \
             backend/uploads/temp \
             backend/uploads/rejected && \
    chown -R node:node /app

USER node

EXPOSE 3000

CMD ["node", "backend/server.js"]
