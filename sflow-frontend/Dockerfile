# Ảnh chạy thật của giao diện: tầng đầu dựng bản tĩnh bằng Node, tầng sau chỉ còn nginx phục vụ thư mục dist/.
# Hai ảnh gốc ghim đúng bản vá để lần dựng nào cũng ra cùng một kết quả; nâng bản thì sửa hai dòng FROM.

FROM node:22.23.4-alpine3.24 AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.30.6-alpine3.24
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
