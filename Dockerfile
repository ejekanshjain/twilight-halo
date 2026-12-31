FROM oven/bun:latest

WORKDIR /app

COPY package.json bun.lock ./

RUN bun install --frozen-lockfile

COPY . .

COPY .env.example .env

RUN bun run build

# With the Postgres World selected, create or update its job tables first
ENTRYPOINT ["sh", "-c", "if [ \"$WORKFLOW_TARGET_WORLD\" = '@workflow/world-postgres' ]; then bun run workflow:setup || exit 1; fi; exec bun start"]
