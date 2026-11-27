FROM composer:2

RUN apk add --no-cache chromium font-dejavu imagemagick nodejs npm \
    && npm install --prefix /opt/preview-renderer --no-audit --no-fund playwright-core@1.62.1 \
    && npm cache clean --force

ENV NODE_BIN=/usr/bin/node
ENV NODE_PATH=/opt/preview-renderer/node_modules
ENV CHROMIUM_BIN=/usr/bin/chromium

COPY editor/package.json editor/package-lock.json /opt/preview-editor/editor/
RUN npm ci --prefix /opt/preview-editor/editor --no-audit --no-fund
COPY editor/index.js editor/editor.css /opt/preview-editor/editor/
COPY preview/index.php /opt/preview-editor/preview/index.php
RUN npm run --prefix /opt/preview-editor/editor build \
    && rm -rf /opt/preview-editor/editor/node_modules \
    && npm cache clean --force
ENV PREVIEW_EDITOR_ASSETS=/opt/preview-editor/editor/dist

COPY renderer/capture.cjs /opt/preview-renderer/capture.cjs
RUN printf '%s' '<!doctype html><p>2-bit preview</p>' \
    | "$NODE_BIN" /opt/preview-renderer/capture.cjs 800 480 > /tmp/preview-smoke.png \
    && test -s /tmp/preview-smoke.png \
    && rm /tmp/preview-smoke.png
