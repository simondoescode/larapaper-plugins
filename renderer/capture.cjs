const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { resolve, sep } = require('node:path');
const { chromium } = require('playwright-core');

const previewRoot = resolve(__dirname, '../preview');
const assetRoot = resolve(previewRoot, 'assets');
const origin = 'http://larapaper-preview.test';

async function capture() {
    const width = Number(process.argv[2]);
    const height = Number(process.argv[3]);
    const html = readFileSync(0, 'utf8');
    const browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_BIN || '/usr/bin/chromium',
        timeout: 10000,
    });

    try {
        const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
        await page.route(origin + '/**', async route => {
            const pathname = decodeURIComponent(new URL(route.request().url()).pathname);
            if (pathname === '/') {
                await route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
                return;
            }

            const file = resolve(previewRoot, '.' + pathname);
            if (file.startsWith(assetRoot + sep)) {
                try {
                    await route.fulfill({ path: file });
                    return;
                } catch (error) {
                    if (error.code !== 'ENOENT' && error.code !== 'EISDIR') throw error;
                }
            }
            await route.fulfill({ status: 404 });
        });
        await page.goto(origin + '/', { waitUntil: 'load', timeout: 10000 });

        const dither = await page.locator('img.image-dither, img.image--dither').count() > 0;
        const screenshot = await page.screenshot({ timeout: 10000 });
        const png = execFileSync(process.env.IMAGEMAGICK_BIN || 'magick', [
            'png:-',
            '(', 'xc:#000000', 'xc:#555555', 'xc:#aaaaaa', 'xc:#ffffff',
            '+append', '-write', 'mpr:og-palette', '+delete', ')',
            ...(dither ? ['-dither', 'FloydSteinberg'] : ['+dither']),
            '-remap', 'mpr:og-palette',
            '-quantize', 'Gray', '-colors', '4',
            '-depth', '2', '-define', 'png:color-type=0', '-define', 'png:bit-depth=2', 'png:-',
        ], { input: screenshot, timeout: 10000 });
        process.stdout.write(png);
    } finally {
        await browser.close();
    }
}

capture().catch(error => {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
});
