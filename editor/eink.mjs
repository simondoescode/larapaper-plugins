// Four equally spaced display levels; diffuse in native pixel coordinates.
export function ditherRgba(rgba, width, height, dither = true, depth = 2) {
    const step = 255 / ((1 << depth) - 1);
    const gray = new Float32Array(width * height);
    for (let i = 0; i < gray.length; i++) {
        const p = i * 4;
        const alpha = rgba[p + 3] / 255;
        gray[i] = (rgba[p] * 0.299 + rgba[p + 1] * 0.587 + rgba[p + 2] * 0.114) * alpha + 255 * (1 - alpha);
    }
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = y * width + x;
            const value = Math.max(0, Math.min(255, gray[i]));
            const level = Math.round(value / step) * step;
            const error = dither ? value - level : 0;
            rgba.fill(level, i * 4, i * 4 + 3);
            rgba[i * 4 + 3] = 255;
            if (x + 1 < width) gray[i + 1] += error * 7 / 16;
            if (y + 1 < height) {
                if (x > 0) gray[i + width - 1] += error * 3 / 16;
                gray[i + width] += error * 5 / 16;
                if (x + 1 < width) gray[i + width + 1] += error / 16;
            }
        }
    }
    return rgba;
}

export function grayscaleRgba(rgba) {
    for(let p=0;p<rgba.length;p+=4) {
        const a=rgba[p+3]/255;
        const v=Math.round((rgba[p]*0.299+rgba[p+1]*0.587+rgba[p+2]*0.114)*a+255*(1-a));
        rgba.fill(v,p,p+3);rgba[p+3]=255;
    }
    return rgba;
}
