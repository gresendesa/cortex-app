# Production image of the Rocket frontend (cortex-app).
#
# Multi-stage (B-030): the final image contains only build/, server.js and
# the locked runtime dependencies. Sources, .git, .env and build tooling never
# reach it. Dependencies are installed in their own layer, so a change in src/
# does not reinstall node_modules.
#
# BuildKit is required (default in docker compose v2; DOCKER_BUILDKIT=1 for docker build).
# Test the static server:  docker build --target test .
# Lint the sources:        docker build --target lint .

# 1. Build dependencies (cached while package.json/yarn.lock do not change)
FROM node:20 AS deps
WORKDIR /app
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile --network-timeout 600000

# 2. React production bundle. ESLint runs in its own stage (B-031): the
#    production build does not lint again on every rebuild.
FROM deps AS build
ENV GENERATE_SOURCEMAP=false \
    DISABLE_ESLINT_PLUGIN=true
COPY public ./public
COPY src ./src
# The webpack 5 and babel caches of react-scripts (node_modules/.cache) live in a
# BuildKit cache mount, so a rebuild after a change in src/ only recompiles what
# changed (B-031). The cache never reaches an image layer; deleting it (docker
# builder prune) only makes the next build a cold one.
RUN --mount=type=cache,id=cortex-app-build-cache,target=/app/node_modules/.cache \
    yarn run build

# 2b. Lint (not part of the default target): docker build --target lint .
#     Fails on ESLint errors, like the build plugin used to; warnings are reported.
FROM deps AS lint
COPY src ./src
RUN npx eslint --ext .js,.jsx src

# 3. Locked runtime dependencies of server.js
FROM node:20-alpine AS runtime-deps
WORKDIR /app
COPY runtime/package.json runtime/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# 4. Static server regression tests (not part of the default target)
FROM runtime-deps AS test
COPY server.js ./
COPY test ./test
CMD ["node", "--test", "test/"]

# 5. Final image
FROM node:20-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=runtime-deps /app/node_modules ./node_modules
COPY --from=build /app/build ./build
COPY server.js ./
USER node
EXPOSE 80
CMD ["node", "server.js"]
