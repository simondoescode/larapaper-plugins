import { ImageMagick, MagickFormat, DitherMethod, ColorSpace, QuantizeSettings } from '@imagemagick/magick-wasm';

// Match the retired Docker renderer's explicit sRGB palette, not an adaptive
// grayscale posterization. PPM is just a portable way to construct its 4x1 map.
const palette = new Uint8Array([80,54,10,52,32,49,10,50,53,53,10,0,0,0,85,85,85,170,170,170,255,255,255]);

export function renderEinkPng(png, dither = false) {
    const remap = new QuantizeSettings();
    remap.ditherMethod = dither ? DitherMethod.FloydSteinberg : DitherMethod.No;
    const quantize = new QuantizeSettings();
    quantize.colorSpace = ColorSpace.Gray;
    quantize.colors = 4;
    quantize.ditherMethod = remap.ditherMethod;
    return ImageMagick.read(palette, MagickFormat.Ppm, map =>
        ImageMagick.readCollection(png, MagickFormat.Png, frames => {
            // The captured PNG is already composited on white.
            frames[0].hasAlpha = false;
            frames.remap(map, remap);
            frames.quantize(quantize);
            const image = frames[0];
            image.depth = 2;
            image.settings.setDefine(MagickFormat.Png, 'color-type', '0');
            image.settings.setDefine(MagickFormat.Png, 'bit-depth', '2');
            return image.write(MagickFormat.Png, bytes => new Uint8Array(bytes));
        }));
}
