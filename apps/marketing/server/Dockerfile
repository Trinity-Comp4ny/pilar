FROM node:22-alpine
WORKDIR /app
COPY server.mjs ./
COPY site ./site
USER node
CMD ["node", "server.mjs"]
