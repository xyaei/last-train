FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server server
COPY shared shared
COPY public public
ENV PORT=8080
EXPOSE 8080
USER node
CMD ["node", "server/index.js"]
