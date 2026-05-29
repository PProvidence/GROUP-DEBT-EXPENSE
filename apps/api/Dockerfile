FROM node:20-alpine AS build
WORKDIR /app

RUN apk add --no-cache openssl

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

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app /app
EXPOSE 3001
CMD ["npm", "run", "start:prod", "-w", "@group-expense/api"]
