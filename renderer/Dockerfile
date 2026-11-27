FROM composer:2

RUN apk add --no-cache chromium font-dejavu imagemagick nodejs npm \
    && npm install --prefix /opt/preview-renderer --no-audit --no-fund playwright-core@1.62.1 \
    && npm cache clean --force

ENV NODE_PATH=/opt/preview-renderer/node_modules
ENV CHROMIUM_BIN=/usr/bin/chromium
