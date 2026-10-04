FROM node:22-alpine AS frontend-build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
ARG VITE_USE_MOCK_BACKEND=false
ENV VITE_USE_MOCK_BACKEND=${VITE_USE_MOCK_BACKEND}
RUN npm run build

FROM python:3.12-slim
WORKDIR /app/web
ENV HOST=0.0.0.0 \
    ARTBOOK_FRONTEND_DIR=/app/web/frontend/dist \
    ARTBOOK_DATA_DIR=/data
COPY backend/ ./backend/
COPY referencia/ ./referencia/
COPY frontend/ ./frontend/
COPY --from=frontend-build /app/frontend/dist ./frontend/dist
EXPOSE 8080
CMD ["python", "backend/serve.py"]
