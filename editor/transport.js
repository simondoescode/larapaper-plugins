export const hosted = globalThis.larapaperHosted;

export const isHosted = Boolean(hosted);

export function previewRequest(url, options) {
    return hosted ? hosted.request(url, options) : fetch(url, options);
}

export async function downloadZip(response) {
    if (!response.ok || response.headers.get('Content-Type') !== 'application/zip') {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error ?? 'Could not create the ZIP file.');
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ?? 'plugin.zip';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
