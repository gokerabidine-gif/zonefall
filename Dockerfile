# Build the browser client, then run the authoritative Node.js + WebSocket server.
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json ./
COPY . .
RUN npm install
RUN npm run build

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=10000
ENV BOTS=99
COPY package.json ./
RUN npm install --omit=dev
COPY --from=build /app/dist ./dist
COPY --from=build /app/server ./server
COPY --from=build /app/shared ./shared
EXPOSE 10000
CMD ["npm", "start"]
