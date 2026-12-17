FROM node:24-alpine

WORKDIR /app

COPY . .

RUN node build.mjs

ENV HOST=0.0.0.0
ENV PORT=3000

EXPOSE 3000

CMD ["node", "server/local.mjs"]
