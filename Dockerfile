FROM node:alpine

WORKDIR /app

COPY . .

RUN npm install

RUN npx vite build

CMD ["node", "main.js"]
