FROM composer:2

RUN apk add --no-cache chromium font-dejavu imagemagick nodejs npm \
    && npm install --prefix /opt/preview-renderer --no-audit --no-fund playwright-core@1.62.1 \
    && npm cache clean --force

ENV NODE_BIN=/usr/bin/node
ENV NODE_PATH=/opt/preview-renderer/node_modules
ENV CHROMIUM_BIN=/usr/bin/chromium

COPY capture.cjs /opt/preview-renderer/capture.cjs
RUN printf '%s' '<!doctype html><p>2-bit preview</p>' \
    | "$NODE_BIN" /opt/preview-renderer/capture.cjs 800 480 > /tmp/preview-smoke.png \
    && test -s /tmp/preview-smoke.png \
    && rm /tmp/preview-smoke.png
