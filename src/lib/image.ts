export function hasExif(data: Uint8Array, type: string) {
  const png = type === 'image/png';
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  for (let offset = png ? 8 : 12; offset + 8 <= data.length;) {
    const name = view.getUint32(png ? offset + 4 : offset);
    if (name === (png ? 0x65584966 : 0x45584946)) return true;
    const length = view.getUint32(png ? offset : offset + 4, !png);
    const next = offset + (png ? 12 + length : 8 + length + length % 2);
    if (next > data.length) return true;
    offset = next;
  }
  return false;
}

export function imageSources(id: string, filename: string, variants: { type: string; width: number; hash: string }[]) {
  const primary = variants.at(-1);
  const base = '/images/' + id + (filename && primary ? '/' + encodeURIComponent(filename) + '.' + primary.type.split('/')[1] : '');
  const sources = variants.map(({ width, hash }) => ({ width, url: base + '?w=' + width + '&v=' + hash }));
  return { url: sources.at(-1)?.url ?? base, sources };
}

export const mediaWidths = [320, 640, 1280, 1920] as const;

export function imageDimensions(data: Uint8Array) {
  if (data.length < 24) return;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const ascii = (offset: number, value: string) => [...value].every((char, i) => data[offset + i] === char.charCodeAt(0));
  const le24 = (offset: number) => data[offset] + 256 * data[offset + 1] + 65536 * data[offset + 2];
  if (view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a && view.getUint32(8) === 13 && ascii(12, 'IHDR')) {
    return { type: 'image/png', width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP') && view.getUint32(4, true) + 8 === data.length) {
    if (data.length >= 30 && ascii(12, 'VP8X')) return { type: 'image/webp', width: 1 + le24(24), height: 1 + le24(27) };
    if (ascii(12, 'VP8L') && data[20] === 0x2f && data.length >= 25) {
      const bits = view.getUint32(21, true);
      return { type: 'image/webp', width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff) };
    }
    if (data.length >= 30 && ascii(12, 'VP8 ') && data[23] === 0x9d && data[24] === 1 && data[25] === 0x2a) {
      return { type: 'image/webp', width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
    }
  }
  if (view.getUint16(0) === 0xffd8 && view.getUint16(data.length - 2) === 0xffd9) {
    for (let n = 2; n + 9 < data.length && n < 1024 * 1024;) {
      if (data[n++] !== 0xff) break;
      while (data[n] === 0xff) n++;
      const marker = data[n++];
      if (marker === 0xda || n + 7 >= data.length) break;
      const length = view.getUint16(n);
      if (length < 2 || n + length > data.length) break;
      if (length >= 8 && [192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker)) {
        return { type: 'image/jpeg', width: view.getUint16(n + 5), height: view.getUint16(n + 3) };
      }
      n += length;
    }
  }
  if (ascii(4, 'ftyp') && (ascii(8, 'avif') || ascii(8, 'avis'))) {
    const findSize = (start: number, end: number, level: number): { type: string; width: number; height: number } | undefined => {
      for (let n = start; n + 8 <= end && n < 1024 * 1024;) {
        const size = view.getUint32(n);
        if (size < 8 || n + size > end) break;
        if (level === 3 && size >= 20 && ascii(n + 4, 'ispe')) {
          return { type: 'image/avif', width: view.getUint32(n + 12), height: view.getUint32(n + 16) };
        }
        const parent = ['meta', 'iprp', 'ipco'][level];
        if (parent && ascii(n + 4, parent)) {
          const result = findSize(n + (level === 0 ? 12 : 8), n + size, level + 1);
          if (result) return result;
        }
        n += size;
      }
    };
    return findSize(0, data.length, 0);
  }
}
