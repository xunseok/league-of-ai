FROM node:24-bookworm-slim

WORKDIR /app
RUN install -d -m 0700 -o node -g node /var/lib/league
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY server.mjs collector.mjs google-auth.mjs ./
COPY public/ ./public/

ENV NODE_ENV=production HOST=0.0.0.0 PORT=4173 LEAGUE_DB=/var/lib/league/league.sqlite SECURE_COOKIES=1
USER node
EXPOSE 4173
CMD ["node", "server.mjs"]
