import { jsPDF } from 'jspdf';

export function formatBytes(bytes = 0) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err || new Error('Image load failed'));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function drawOnCanvas(img, scale = 1, fillWhite = false) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext('2d');
  if (fillWhite) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Convert an image File to JPG, PNG, or WEBP in-browser.
 */
export async function convertImageFormat(file, format = 'jpeg', quality = 0.92) {
  const norm = format.toLowerCase();
  const mime =
    norm === 'png'
      ? 'image/png'
      : norm === 'webp'
      ? 'image/webp'
      : 'image/jpeg';
  const ext = norm === 'png' ? 'png' : norm === 'webp' ? 'webp' : 'jpg';

  const img = await loadImageElement(file);
  const canvas = drawOnCanvas(img, 1, mime === 'image/jpeg');
  const blob = await canvasToBlob(canvas, mime, quality);
  if (!blob) throw new Error('Format conversion failed');

  const base = (file.name || 'image').replace(/\.[^.]+$/, '');
  const outFile = new File([blob], `${base}.${ext}`, { type: mime });
  return {
    file: outFile,
    ext: ext.toUpperCase(),
    originalSize: file.size,
    newSize: outFile.size,
  };
}

/**
 * Compress an image File to fit under targetKB (or smart compress if targetKB is null).
 */
export async function compressImageFile(file, targetKB = 200) {
  const img = await loadImageElement(file);
  const targetBytes = targetKB ? targetKB * 1024 : Math.max(40 * 1024, Math.round(file.size * 0.4));
  const mime = file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
  const ext = mime === 'image/webp' ? 'webp' : 'jpg';

  let scale = 1;
  if (img.naturalWidth > 2200) {
    scale = 2200 / img.naturalWidth;
  }

  let bestBlob = null;
  for (let step = 0; step < 5; step++) {
    const canvas = drawOnCanvas(img, scale, mime === 'image/jpeg');
    let q = 0.85;
    for (let qStep = 0; qStep < 6; qStep++) {
      const blob = await canvasToBlob(canvas, mime, q);
      if (blob) {
        bestBlob = blob;
        if (blob.size <= targetBytes) {
          const base = (file.name || 'image').replace(/\.[^.]+$/, '');
          const outFile = new File([blob], `${base}_compressed.${ext}`, { type: mime });
          return {
            file: outFile,
            originalSize: file.size,
            newSize: outFile.size,
          };
        }
      }
      q -= 0.14;
      if (q < 0.2) break;
    }
    scale *= 0.78;
    if (scale < 0.25) break;
  }

  if (!bestBlob) throw new Error('Compression failed');
  const base = (file.name || 'image').replace(/\.[^.]+$/, '');
  const outFile = new File([bestBlob], `${base}_compressed.${ext}`, { type: mime });
  return {
    file: outFile,
    originalSize: file.size,
    newSize: outFile.size,
  };
}

/**
 * Combine 1-3 images into a clean multi-page PDF using jsPDF.
 */
export async function convertImagesToPdf(files, { targetKB = null, outputName = 'Doxie_Merged' } = {}) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new Error('No images selected');
  }

  const perImageBudgetKB = targetKB
    ? Math.max(35, Math.floor((targetKB * 0.9) / files.length))
    : 350;

  let doc = null;

  for (let i = 0; i < files.length; i++) {
    const compressed = await compressImageFile(files[i], perImageBudgetKB);
    const img = await loadImageElement(compressed.file);
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(compressed.file);
    });

    const isLandscape = img.naturalWidth > img.naturalHeight;
    const orientation = isLandscape ? 'l' : 'p';

    if (i === 0) {
      doc = new jsPDF({ orientation, unit: 'mm', format: 'a4', compress: true });
    } else {
      doc.addPage('a4', orientation);
    }

    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 8;
    const maxW = pageW - margin * 2;
    const maxH = pageH - margin * 2;

    const imgRatio = img.naturalWidth / img.naturalHeight;
    let drawW = maxW;
    let drawH = drawW / imgRatio;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * imgRatio;
    }

    const x = (pageW - drawW) / 2;
    const y = (pageH - drawH) / 2;
    doc.addImage(dataUrl, 'JPEG', x, y, drawW, drawH, undefined, 'FAST');
  }

  const pdfBlob = doc.output('blob');
  const safeName = (outputName || 'Doxie_Merged').replace(/[^a-zA-Z0-9_-]/g, '_');
  const outFile = new File([pdfBlob], `${safeName}.pdf`, { type: 'application/pdf' });
  const totalOriginal = files.reduce((acc, f) => acc + (f.size || 0), 0);

  return {
    file: outFile,
    originalSize: totalOriginal,
    newSize: outFile.size,
    pageCount: files.length,
  };
}

/**
 * Parse natural Hinglish / English instructions when photos are attached in Doxie's input.
 */
export function parseDoxiePhotoInstruction(text = '') {
  const lower = text.toLowerCase().trim();

  // Extract target KB / MB if user typed something like "200kb", "150 kb", "1mb"
  let targetKB = null;
  const kbMatch = lower.match(/(\d+(?:\.\d+)?)\s*kb\b/);
  const mbMatch = lower.match(/(\d+(?:\.\d+)?)\s*mb\b/);
  if (kbMatch) {
    targetKB = Math.max(20, Math.round(Number(kbMatch[1])));
  } else if (mbMatch) {
    targetKB = Math.max(50, Math.round(Number(mbMatch[1]) * 1024));
  }

  const wantsPdf = /\b(pdf|merge|combine|ek sath|jod)\b/.test(lower);
  const wantsPng = /\bpng\b/.test(lower);
  const wantsWebp = /\bwebp\b/.test(lower);
  const wantsJpg = /\b(jpg|jpeg)\b/.test(lower);
  const wantsCompress = /\b(compress|size|kam|chota|chhota|reduce|kb|mb|resize|shrink)\b/.test(lower);
  const wantsVault = /\b(vault|save|scan|upload|ocr|surakshit)\b/.test(lower);

  if (wantsVault && !wantsPdf && !wantsCompress && !wantsPng && !wantsWebp && !wantsJpg) {
    return { action: 'vault' };
  }
  if (wantsPdf) {
    return { action: 'pdf', targetKB };
  }
  if (wantsPng) {
    return { action: 'convert', format: 'png' };
  }
  if (wantsWebp) {
    return { action: 'convert', format: 'webp' };
  }
  if (wantsJpg && !wantsCompress) {
    return { action: 'convert', format: 'jpeg' };
  }
  if (wantsCompress) {
    return { action: 'compress', targetKB: targetKB || 200 };
  }

  return { action: 'ask' };
}
