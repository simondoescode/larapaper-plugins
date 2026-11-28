FROM node:24-bookworm-slim AS editor-build

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /opt/preview-editor/editor
COPY editor/package.json editor/package-lock.json ./
RUN --mount=type=secret,id=npm_registry_ca \
    if [ -s /run/secrets/npm_registry_ca ]; then \
        export NODE_EXTRA_CA_CERTS=/run/secrets/npm_registry_ca; \
    fi; \
    NODE_USE_SYSTEM_CA=1 npm ci --no-audit --no-fund --fetch-timeout=30000 --loglevel=http
COPY editor/*.jsx editor/*.js editor/editor.css ./
RUN npm run build

FROM composer:2

RUN apk add --no-cache chromium font-dejavu imagemagick nodejs npm \
    && npm install --prefix /opt/preview-renderer --no-audit --no-fund playwright-core@1.62.1 \
    && npm cache clean --force

ENV NODE_BIN=/usr/bin/node
ENV NODE_PATH=/opt/preview-renderer/node_modules
ENV CHROMIUM_BIN=/usr/bin/chromium

COPY --from=editor-build /opt/preview-editor/editor/dist /opt/preview-editor/editor/dist
ENV PREVIEW_EDITOR_ASSETS=/opt/preview-editor/editor/dist

COPY renderer/capture.cjs /opt/preview-renderer/capture.cjs
RUN printf '%s' '<!doctype html><p>2-bit preview</p>' \
    | "$NODE_BIN" /opt/preview-renderer/capture.cjs 800 480 > /tmp/preview-smoke.png \
    && test -s /tmp/preview-smoke.png \
    && rm /tmp/preview-smoke.png
