FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ARG NEXT_PUBLIC_SANDBOX=1
ARG NEXT_PUBLIC_VIDEO_SERVICE=0
ENV NEXT_PUBLIC_SANDBOX=${NEXT_PUBLIC_SANDBOX} NEXT_PUBLIC_VIDEO_SERVICE=${NEXT_PUBLIC_VIDEO_SERVICE} NEXT_TELEMETRY_DISABLED=1
RUN npm run build
FROM node:24-bookworm-slim
ARG NEXT_PUBLIC_SANDBOX=1
LABEL org.videojob.sandbox=${NEXT_PUBLIC_SANDBOX}
WORKDIR /app
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
ENV HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
USER node
CMD ["node","server.js"]
