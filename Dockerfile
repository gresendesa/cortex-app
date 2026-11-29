# Production image of the Rocket frontend (cortex-app).
#
# Multi-stage (B-030): the final image contains only build/, server.js and
# the locked runtime dependencies. Sources, .git, .env and build tooling never
# reach it. Dependencies are installed in their own layer, so a change in src/
# does not reinstall node_modules.
#
# Test the static server:  docker build --target test .

# 1. Build dependencies (cached while package.json/yarn.lock do not change)
FROM node:20 AS deps
WORKDIR /app
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile --network-timeout 600000

# 2. React production bundle
FROM deps AS build
ENV GENERATE_SOURCEMAP=false
COPY public ./public
COPY src ./src
RUN yarn run build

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
