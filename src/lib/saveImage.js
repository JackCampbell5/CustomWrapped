// Save an SVG document (as text) as a PNG download. Web fonts don't load inside an SVG drawn as an
// image, so give the SVG a system font stack.

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export { esc as escapeXml };

/**
 * @param {string} svgText  a complete <svg> with xmlns, width and height
 * @param {number} w  width in CSS px
 * @param {number} h  height in CSS px
 * @param {string} name  file name
 * @param {number} [scale]  pixel density of the PNG
 * @returns {Promise<void>}
 */
export function downloadSvgAsPng(svgText, w, h, name, scale = 2) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = Math.round(w * scale);
      c.height = Math.round(h * scale);
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((blob) => {
        if (!blob) return reject(new Error('Could not make the image'));
        const a = document.createElement('a');
        a.download = name;
        a.href = URL.createObjectURL(blob);
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        resolve();
      }, 'image/png');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not draw the image'));
    };
    img.src = url;
  });
}

/** Greedy word wrap by character count (for SVG text, which doesn't wrap). */
export function wrapChars(text, n) {
  const lines = [];
  for (const w of String(text).split(/\s+/)) {
    const last = lines.at(-1);
    if (last != null && `${last} ${w}`.length <= n) lines[lines.length - 1] = `${last} ${w}`;
    else lines.push(w);
  }
  return lines;
}
