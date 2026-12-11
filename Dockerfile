FROM node:22-alpine AS build
WORKDIR /app
ARG VITE_API_BASE_URL=http://localhost:8000
ARG VITE_USE_MOCK_API=true
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL} VITE_USE_MOCK_API=${VITE_USE_MOCK_API}
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm run check:offline

FROM nginx:1.27-alpine AS runtime
ENV API_CONNECT_SRC=http://localhost:8000 NGINX_ENVSUBST_FILTER=API_CONNECT_SRC
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
