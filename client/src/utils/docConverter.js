/**
 * Client-Side Document Format Converter & Compressor
 * Runs 100% in the browser (zero server upload needed) with lazy-loaded jspdf & pdfjs-dist.
 */

async function loadImageElement(source) {
  let objectUrl = null;
  const src =
    typeof source === 'string'
      ? source
      : (objectUrl = URL.createObjectURL(source));

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = (err) => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      reject(err || new Error('Failed to load image'));
    };
    img.src = src;
  });
}

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Canvas conversion failed'))),
      mimeType,
      quality
    );
  });
}

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Convert an image (File, Blob, or URL) to JPG, PNG, or WEBP.
 */
export async function convertImageFormat(source, targetMime = 'image/jpeg', quality = 0.92, baseName = 'document') {
  const img = await loadImageElement(source);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (targetMime === 'image/jpeg') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(img, 0, 0, w, h);

  const blob = await canvasToBlob(canvas, targetMime, quality);
  const ext = targetMime === 'image/png' ? 'png' : targetMime === 'image/webp' ? 'webp' : 'jpg';
  const cleanBase = baseName.replace(/\.[^.]+$/, '') || 'document';
  return {
    blob,
    fileName: `${cleanBase}.${ext}`,
    sizeBytes: blob.size,
  };
}

/**
 * Compress an image under a target KB limit (e.g., 100 KB, 200 KB, 500 KB for Govt forms).
 */
export async function compressImageToTargetKB(source, targetKB = 200, baseName = 'document') {
  const img = await loadImageElement(source);
  const maxBytes = targetKB * 1024;
  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;

  // Cap initial dimensions if huge (e.g. > 2200px)
  if (Math.max(w, h) > 2200) {
    const s = 2200 / Math.max(w, h);
    w = Math.round(w * s);
    h = Math.round(h * s);
  }

  let bestBlob = null;
  for (let pass = 0; pass < 3; pass++) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    let low = 0.15;
    let high = 0.94;
    for (let i = 0; i < 6; i++) {
      const mid = (low + high) / 2;
      const blob = await canvasToBlob(canvas, 'image/jpeg', mid);
      if (blob.size <= maxBytes) {
        bestBlob = blob;
        low = mid;
      } else {
        high = mid;
      }
    }

    if (bestBlob) break;
    // Downscale 25% if even q=0.15 exceeded targetKB
    w = Math.max(320, Math.round(w * 0.75));
    h = Math.max(320, Math.round(h * 0.75));
    bestBlob = await canvasToBlob(canvas, 'image/jpeg', 0.25);
  }

  const cleanBase = baseName.replace(/\.[^.]+$/, '') || 'document';
  return {
    blob: bestBlob,
    fileName: `${cleanBase}_${targetKB}kb.jpg`,
    sizeBytes: bestBlob.size,
  };
}

/**
 * Convert 1 or more images (Files or URLs) into a single clean A4 PDF (lazy-loads jspdf).
 */
export async function imagesToPdf(sources, outputName = 'document.pdf') {
  const list = Array.isArray(sources) ? sources : [sources];
  if (list.length === 0) throw new Error('Select at least one image');

  const { jsPDF } = await import('jspdf');
  let pdf = null;

  for (let i = 0; i < list.length; i++) {
    const img = await loadImageElement(list[i]);
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const orientation = w > h ? 'landscape' : 'portrait';

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);

    if (i === 0) {
      pdf = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
    } else {
      pdf.addPage('a4', orientation);
    }

    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const margin = 8;
    const availW = pageW - margin * 2;
    const availH = pageH - margin * 2;
    const ratio = Math.min(availW / w, availH / h);
    const drawW = w * ratio;
    const drawH = h * ratio;
    const x = (pageW - drawW) / 2;
    const y = (pageH - drawH) / 2;

    pdf.addImage(dataUrl, 'JPEG', x, y, drawW, drawH);
  }

  const blob = pdf.output('blob');
  const cleanName = outputName.toLowerCase().endsWith('.pdf')
    ? outputName
    : `${outputName.replace(/\.[^.]+$/, '') || 'document'}.pdf`;
  return {
    blob,
    fileName: cleanName,
    sizeBytes: blob.size,
  };
}

/**
 * Convert a PDF (File, Blob, or URL) into JPEG/PNG images (lazy-loads pdfjs-dist).
 */
export async function pdfToImages(source, targetMime = 'image/jpeg', scale = 2, baseName = 'page') {
  const pdfjsLib = await import('pdfjs-dist');
  const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;

  let arrayBuffer;
  if (typeof source === 'string') {
    const resp = await fetch(source);
    if (!resp.ok) throw new Error('Failed to fetch PDF for conversion');
    arrayBuffer = await resp.arrayBuffer();
  } else {
    arrayBuffer = await source.arrayBuffer();
  }

  const pdfDoc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const pages = [];
  const ext = targetMime === 'image/png' ? 'png' : 'jpg';
  const cleanBase = baseName.replace(/\.[^.]+$/, '') || 'page';

  for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport }).promise;
    const blob = await canvasToBlob(canvas, targetMime, 0.92);
    pages.push({
      pageNum,
      blob,
      previewUrl: URL.createObjectURL(blob),
      fileName: `${cleanBase}_page_${pageNum}.${ext}`,
      sizeBytes: blob.size,
    });
  }

  return pages;
}
