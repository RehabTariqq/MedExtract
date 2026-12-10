# ---- build stage ----
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# The API address is baked into the JS at build time.
# docker-compose passes "/" to use nginx /api/ proxy; standalone builds default to Render backend.
ARG VITE_API_URL=https://medextract-backend-mjjf.onrender.com
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

# ---- serve stage ----
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
