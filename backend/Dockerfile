# syntax=docker/dockerfile:1
# API de RutaAccesible con @hono/node-server (plan B a Vercel: Cloud Run u otro host de contenedores).
# Se construye desde la RAÍZ del repo (necesita package-lock.json del monorepo y prompts/):
#   docker build -f backend/Dockerfile -t rutaaccesible-api --build-arg GIT_SHA=$(git rev-parse HEAD) .
# Variables de entorno en tiempo de ejecución (nombres en .env.example; nunca en la imagen).

ARG NODE_VERSION=26

# 1) Compila TypeScript → JavaScript (con las dependencias de desarrollo).
FROM node:${NODE_VERSION}-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --workspace backend --ignore-scripts
COPY backend/tsconfig.json backend/tsconfig.build.json backend/
COPY backend/src backend/src
RUN npx --workspace backend tsc -p tsconfig.build.json

# 2) Solo dependencias de producción.
FROM node:${NODE_VERSION}-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --workspace backend --omit=dev --ignore-scripts && npm cache clean --force

# 3) Imagen final: Node, dependencias de producción, el JS compilado y los prompts.
FROM node:${NODE_VERSION}-bookworm-slim
ARG GIT_SHA=""
ENV NODE_ENV=production \
    PORT=8080 \
    GIT_SHA=${GIT_SHA}
WORKDIR /app
# Todo lo instalado (npm puede dejar dependencias en backend/node_modules si hay versiones distintas).
COPY --from=deps /app ./
COPY --from=build /app/backend/dist backend/dist
COPY prompts prompts
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "backend/dist/node.js"]
