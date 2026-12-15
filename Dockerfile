FROM oven/bun:1.3

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

COPY . .

ENV NODE_ENV=production
EXPOSE 3000

# One image, two services. Railway sets the start command per service:
#   API:    bun run start:api
#   Worker: bun run start:worker
CMD ["bun", "run", "start:api"]
