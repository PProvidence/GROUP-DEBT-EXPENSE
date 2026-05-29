FROM node:20-alpine AS build
WORKDIR /app

COPY package.json package.json
COPY tsconfig.base.json tsconfig.base.json
COPY apps/web/package.json apps/web/package.json
COPY packages/domain/package.json packages/domain/package.json
RUN npm install

COPY packages packages
COPY apps/web apps/web
RUN npm run build -w @group-expense/domain
RUN npm run build -w @group-expense/web

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app /app
EXPOSE 3000
CMD ["npm", "run", "start", "-w", "@group-expense/web"]
