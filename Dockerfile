FROM node:22-bookworm-slim

WORKDIR /app

COPY server/package.json server/package-lock.json ./server/
RUN cd server && npm ci --omit=dev

COPY server ./server
COPY js3d ./js3d

ENV NODE_ENV=production
ENV PORT=8790
ENV DATA_DIR=/var/data/

EXPOSE 8790

CMD ["node", "server/index.js"]
