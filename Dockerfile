FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production \
    NO_OPEN=1 \
    PORT=5173 \
    DATA_DIR=/app/data
COPY package.json server.mjs index.html favicon.svg ./
COPY css ./css
COPY js ./js
RUN mkdir -p /app/data && chown -R node:node /app/data
VOLUME ["/app/data"]
EXPOSE 5173
USER node
CMD ["node", "server.mjs"]
