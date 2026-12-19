FROM node:22-alpine AS frontend-build
# O prebuild deriva o mini do BusyTeX a partir do texlive-extra (usa Python e LZ4).
RUN apk add --no-cache python3 lz4-libs
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
# O alias `@app/enterprise` do vite.config.js resolve para `../packages/...` —
# o stub dos pontos de extensão da conta. O contexto do frontend não traz essa
# pasta, então sem esta linha o build MORRE com "Could not resolve", depois de
# já ter gastado o `npm ci`. O `.dockerignore` não exclui `packages/`.
COPY packages/ /app/packages/
# O prebuild confere o orçamento CSS a partir da raiz do monorepo.
COPY scripts/verificar-css.mjs scripts/css-orcamento.json /app/scripts/
ARG VITE_USE_MOCK_BACKEND=false
ENV VITE_USE_MOCK_BACKEND=${VITE_USE_MOCK_BACKEND}
RUN npm run build

FROM python:3.12-slim
WORKDIR /app/web
# Prefixo novo (MEUTEMPLATE_*); o backend também aceita ARTBOOK_* na transição.
ENV HOST=0.0.0.0 \
    MEUTEMPLATE_FRONTEND_DIR=/app/web/frontend/dist \
    MEUTEMPLATE_DATA_DIR=/data
COPY backend/ ./backend/
COPY referencia/ ./referencia/
COPY frontend/ ./frontend/
COPY --from=frontend-build /app/frontend/dist ./frontend/dist
EXPOSE 8080
CMD ["python", "backend/serve.py"]
