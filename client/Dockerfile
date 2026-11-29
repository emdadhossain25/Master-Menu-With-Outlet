# Client image. Build:  docker build -t pos-client ./client
#
# Two stages, like building an APK and shipping only the APK:
#   1. "build": Node + all dev tools run `vite build` -> static files in dist/
#   2. final:   tiny nginx image that only serves dist/ (no Node at all)

# ---------- stage 1: build ----------
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# Baked in at BUILD time (Vite replaces import.meta.env.VITE_API_URL in the JS).
# Empty = call relative /api, which nginx below forwards to the API container.
ARG VITE_API_URL=
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

# ---------- stage 2: serve ----------
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
