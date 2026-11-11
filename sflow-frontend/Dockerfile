# BE-35: ghim đúng bản vá thay vì thẻ trôi (node:22-alpine, nginx:stable-alpine)
# để bản dựng lặp lại được. Nâng bản có chủ đích, không trôi theo registry.
FROM node:22.20.0-alpine3.22 AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.29.2-alpine3.22
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
