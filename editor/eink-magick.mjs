import { ImageMagick, MagickFormat, DitherMethod, ColorSpace, QuantizeSettings } from '@imagemagick/magick-wasm';

// Match the retired Docker renderer's explicit sRGB palette, not an adaptive
// grayscale posterization. PPM is just a portable way to construct its 4x1 map.
function grayscalePalette(depth) {
    const levels=1 << depth;
    const header=new TextEncoder().encode('P6\n'+levels+' 1\n255\n');
    const bytes=new Uint8Array(header.length+levels*3);bytes.set(header);
    for(let i=0;i<levels;i++) bytes.fill(Math.round(i*255/(levels-1)),header.length+i*3,header.length+i*3+3);
    return bytes;
}

export function renderEinkPng(png, dither = false, depth = 2) {
    if (![1,2,4].includes(depth)) throw new Error('Unsupported grayscale depth.');
    const palette=grayscalePalette(depth);
    const remap = new QuantizeSettings();
    remap.ditherMethod = dither ? DitherMethod.FloydSteinberg : DitherMethod.No;
    const quantize = new QuantizeSettings();
    quantize.colorSpace = ColorSpace.Gray;
    quantize.colors = 1 << depth;
    quantize.ditherMethod = remap.ditherMethod;
    return ImageMagick.read(palette, MagickFormat.Ppm, map =>
        ImageMagick.readCollection(png, MagickFormat.Png, frames => {
            // The captured PNG is already composited on white.
            frames[0].hasAlpha = false;
            frames.remap(map, remap);
            frames.quantize(quantize);
            const image = frames[0];
            image.depth = depth;
            image.settings.setDefine(MagickFormat.Png, 'color-type', '0');
            image.settings.setDefine(MagickFormat.Png, 'bit-depth', String(depth));
            return image.write(MagickFormat.Png, bytes => new Uint8Array(bytes));
        }));
}
