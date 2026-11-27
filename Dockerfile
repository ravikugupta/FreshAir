# ─────────────────────────────────────────────
# Stage 1: Builder
# Installs all deps, builds the React frontend
# with Vite, and bundles server.ts with esbuild.
# ─────────────────────────────────────────────
FROM node:22-alpine AS builder

WORKDIR /app

# Copy package files first for better layer caching
COPY package.json package-lock.json* bun.lock* ./

# Install all dependencies (including devDependencies needed for build)
RUN npm install --frozen-lockfile 2>/dev/null || npm install

# Copy source files
COPY . .

# Accept VITE_GOOGLE_MAPS_API_KEY as a build arg so Vite can embed it
# in the frontend bundle at build time.
ARG VITE_GOOGLE_MAPS_API_KEY
ENV VITE_GOOGLE_MAPS_API_KEY=${VITE_GOOGLE_MAPS_API_KEY}

# Build the React frontend into /app/dist
RUN npm run build

# Bundle server.ts + server/* into a single server.js using esbuild.
# --bundle: tree-shakes and inlines all local imports
# --platform=node: targets Node.js (uses built-in modules)
# --format=esm: matches "type":"module" in package.json
# --external:*: exclude node_modules from the bundle so the
#               runner stage can still resolve them from node_modules
RUN node_modules/.bin/esbuild server.ts \
      --bundle \
      --platform=node \
      --format=esm \
      --outfile=server.js \
      --external:express \
      --external:ws \
      --external:dotenv \
      --external:vite \
      --external:"@google/genai" \
      --external:"@googlemaps/*" \
      --packages=external

# ─────────────────────────────────────────────
# Stage 2: Runner
# Minimal production image — only what's needed
# to run the compiled server and serve the app.
# ─────────────────────────────────────────────
FROM node:22-alpine AS runner

WORKDIR /app

# Copy package.json (needed for "type":"module" resolution)
COPY --from=builder /app/package.json ./package.json

# Install only production dependencies
COPY --from=builder /app/package-lock.json* /app/bun.lock* ./
RUN npm install --omit=dev --frozen-lockfile 2>/dev/null || npm install --omit=dev

# Copy the Vite-built frontend
COPY --from=builder /app/dist ./dist

# Copy the esbuild-bundled server
COPY --from=builder /app/server.js ./server.js

# Cloud Run injects PORT env var (defaults to 8080)
ENV PORT=8080
ENV NODE_ENV=production

EXPOSE 8080

# Start the server
CMD ["node", "server.js"]
