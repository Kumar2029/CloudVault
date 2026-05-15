FROM node:20-alpine AS frontend
WORKDIR /app/client
COPY client/package.json ./
RUN npm install
COPY client/ ./
RUN npm run build

FROM node:20-alpine
RUN apk add --no-cache openssl
WORKDIR /app
COPY server/package.json ./
COPY server/prisma ./prisma
RUN npm install --omit=dev && npx prisma generate
COPY server/src ./src
COPY --from=frontend /app/client/build ./public
EXPOSE 5000
CMD ["sh", "-c", "npx prisma migrate deploy && node src/index.js"]
