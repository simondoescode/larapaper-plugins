import { ImageMagick, MagickFormat, DitherMethod } from '@imagemagick/magick-wasm';

// The capture canvas already composites the widget on white.
export function renderEinkPng(png) {
    return ImageMagick.read(png, MagickFormat.Png, image => {
        image.hasAlpha = false;
        image.grayscale();
        image.posterize(4, DitherMethod.FloydSteinberg);
        image.depth = 2;
        image.settings.setDefine(MagickFormat.Png, 'bit-depth', '2');
        return image.write(MagickFormat.Png, bytes => new Uint8Array(bytes));
    });
}
