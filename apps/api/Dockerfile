FROM node:20-slim AS build
WORKDIR /app

# Use apt-get for Debian instead of apk
RUN apt-get update -y && apt-get install -y openssl

COPY package.json package.json
COPY tsconfig.base.json tsconfig.base.json
COPY apps/api/package.json apps/api/package.json
COPY packages/domain/package.json packages/domain/package.json
RUN npm install

COPY packages packages
COPY apps/api apps/api
RUN npm run build -w @group-expense/domain
RUN npm run prisma:generate -w @group-expense/api
RUN npm run build -w @group-expense/api

FROM node:20-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

# Install openssl for runtime
RUN apt-get update -y && apt-get install -y openssl

COPY --from=build /app /app
EXPOSE 3001
CMD ["npm", "run", "start:prod", "-w", "@group-expense/api"]
