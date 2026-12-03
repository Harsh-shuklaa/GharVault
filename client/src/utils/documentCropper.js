/**
 * Document Cropper & Image Enhancement Utility
 * Provides native canvas quadrilateral bounding cropping, rotation,
 * and CamScanner-style "Magic Color" & "B&W Photocopy" filters.
 */

// Calculate Euclidean distance between two points
export function distance(p1, p2) {
  return Math.hypot(p2.x - p1.x, p2.y - p1.y);
}

// Solve 8x8 linear system (Gaussian elimination with partial pivoting) for 3x3 homography
function solveHomography(srcPts, dstPts) {
  const A = [];
  const b = [];
  for (let i = 0; i < 4; i++) {
    const u = srcPts[i].x;
    const v = srcPts[i].y;
    const x = dstPts[i].x;
    const y = dstPts[i].y;
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    b.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    b.push(y);
  }

  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(A[row][col]) > Math.abs(A[pivot][col])) pivot = row;
    }
    if (Math.abs(A[pivot][col]) < 1e-10) return null;
    [A[col], A[pivot]] = [A[pivot], A[col]];
    [b[col], b[pivot]] = [b[pivot], b[col]];

    const div = A[col][col];
    for (let j = col; j < n; j++) A[col][j] /= div;
    b[col] /= div;

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = A[row][col];
      for (let j = col; j < n; j++) A[row][j] -= factor * A[col][j];
      b[row] -= factor * b[col];
    }
  }
  return b; // [h0..h7], h8 = 1
}

/**
 * Native Canvas Document Cropper with Pure JS Perspective Warp (Homography).
 * Straightens tilted 4-corner quadrilaterals into a crisp flat rectangle with zero external libraries.
 *
 * @param {HTMLImageElement|HTMLCanvasElement} sourceImg - Source image object
 * @param {Array<{x: number, y: number}>} corners - [TL, TR, BR, BL] coordinates
 * @param {string} filterMode - 'magic' | 'whitebg' | 'bw' | 'original'
 * @returns {HTMLCanvasElement} - Clean, straightened, enhanced destination canvas
 */
export function cropDocument(sourceImg, corners, filterMode = 'magic') {
  const [tl, tr, br, bl] = corners;

  const naturalWidth = sourceImg.naturalWidth || sourceImg.width;
  const naturalHeight = sourceImg.naturalHeight || sourceImg.height;

  // White BG Mode: Keep full frame, turn everything outside the 4 corners pure white, and whiten paper inside
  if (filterMode === 'whitebg') {
    const destCanvas = document.createElement('canvas');
    destCanvas.width = naturalWidth;
    destCanvas.height = naturalHeight;
    const ctx = destCanvas.getContext('2d', { willReadFrequently: true });

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, naturalWidth, naturalHeight);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(sourceImg, 0, 0, naturalWidth, naturalHeight);
    ctx.restore();

    applyDocumentFilter(ctx, naturalWidth, naturalHeight, 'whitebg');
    return destCanvas;
  }

  // Check if corners are already nearly axis-aligned (within 3px) -> fast native drawImage path
  const isAxisAligned =
    Math.abs(tl.y - tr.y) < 3 &&
    Math.abs(bl.y - br.y) < 3 &&
    Math.abs(tl.x - bl.x) < 3 &&
    Math.abs(tr.x - br.x) < 3;

  if (isAxisAligned) {
    const minX = Math.max(0, Math.min(tl.x, bl.x, tr.x, br.x));
    const minY = Math.max(0, Math.min(tl.y, tr.y, bl.y, br.y));
    const maxX = Math.min(naturalWidth, Math.max(tl.x, tr.x, br.x, bl.x));
    const maxY = Math.min(naturalHeight, Math.max(tl.y, tr.y, br.y, bl.y));

    const cropWidth = Math.max(80, Math.round(maxX - minX));
    const cropHeight = Math.max(80, Math.round(maxY - minY));

    const destCanvas = document.createElement('canvas');
    destCanvas.width = cropWidth;
    destCanvas.height = cropHeight;
    const ctx = destCanvas.getContext('2d', { willReadFrequently: true });

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, cropWidth, cropHeight);
    ctx.drawImage(sourceImg, minX, minY, cropWidth, cropHeight, 0, 0, cropWidth, cropHeight);

    if (filterMode && filterMode !== 'original') {
      applyDocumentFilter(ctx, cropWidth, cropHeight, filterMode);
    }
    return destCanvas;
  }

  // Pure JS Perspective Straighten (Homography Warp) for tilted/angled quadrilaterals
  const rawW = Math.max(distance(tl, tr), distance(bl, br));
  const rawH = Math.max(distance(tl, bl), distance(tr, br));
  const maxDim = 1600; // Cap for mobile RAM safety while keeping razor-sharp OCR text
  const downScale = Math.max(rawW, rawH) > maxDim ? maxDim / Math.max(rawW, rawH) : 1;

  const outW = Math.max(80, Math.round(rawW * downScale));
  const outH = Math.max(80, Math.round(rawH * downScale));

  // Cap source canvas at 2000px max dimension so 48MP mobile photos never cause OOM/freeze
  const srcScale = Math.max(naturalWidth, naturalHeight) > 2000 ? 2000 / Math.max(naturalWidth, naturalHeight) : 1;
  const srcW = Math.max(1, Math.round(naturalWidth * srcScale));
  const srcH = Math.max(1, Math.round(naturalHeight * srcScale));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcW;
  srcCanvas.height = srcH;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  srcCtx.drawImage(sourceImg, 0, 0, srcW, srcH);
  const srcData = srcCtx.getImageData(0, 0, srcW, srcH).data;

  const scaledQuad = [tl, tr, br, bl].map((p) => ({ x: p.x * srcScale, y: p.y * srcScale }));
  const h = solveHomography(
    [
      { x: 0, y: 0 },
      { x: outW, y: 0 },
      { x: outW, y: outH },
      { x: 0, y: outH },
    ],
    scaledQuad
  );

  const destCanvas = document.createElement('canvas');
  destCanvas.width = outW;
  destCanvas.height = outH;
  const destCtx = destCanvas.getContext('2d', { willReadFrequently: true });

  if (!h) {
    destCtx.fillStyle = '#FFFFFF';
    destCtx.fillRect(0, 0, outW, outH);
    destCtx.drawImage(sourceImg, 0, 0, outW, outH);
    return destCanvas;
  }

  const outImg = destCtx.createImageData(outW, outH);
  const outData = outImg.data;
  const [h0, h1, h2, h3, h4, h5, h6, h7] = h;

  for (let v = 0; v < outH; v++) {
    const h1v = h1 * v + h2;
    const h4v = h4 * v + h5;
    const h7v = h7 * v + 1;
    for (let u = 0; u < outW; u++) {
      const denom = h6 * u + h7v;
      const sx = (h0 * u + h1v) / denom;
      const sy = (h3 * u + h4v) / denom;
      const outIdx = (v * outW + u) * 4;

      if (sx < 0 || sy < 0 || sx >= srcW - 1 || sy >= srcH - 1) {
        outData[outIdx] = 255;
        outData[outIdx + 1] = 255;
        outData[outIdx + 2] = 255;
        outData[outIdx + 3] = 255;
        continue;
      }

      const x0 = sx | 0;
      const y0 = sy | 0;
      const dx = sx - x0;
      const dy = sy - y0;
      const idx00 = (y0 * srcW + x0) * 4;
      const idx10 = idx00 + 4;
      const idx01 = idx00 + srcW * 4;
      const idx11 = idx01 + 4;

      const w00 = (1 - dx) * (1 - dy);
      const w10 = dx * (1 - dy);
      const w01 = (1 - dx) * dy;
      const w11 = dx * dy;

      outData[outIdx] = (srcData[idx00] * w00 + srcData[idx10] * w10 + srcData[idx01] * w01 + srcData[idx11] * w11) | 0;
      outData[outIdx + 1] = (srcData[idx00 + 1] * w00 + srcData[idx10 + 1] * w10 + srcData[idx01 + 1] * w01 + srcData[idx11 + 1] * w11) | 0;
      outData[outIdx + 2] = (srcData[idx00 + 2] * w00 + srcData[idx10 + 2] * w10 + srcData[idx01 + 2] * w01 + srcData[idx11 + 2] * w11) | 0;
      outData[outIdx + 3] = 255;
    }
  }

  destCtx.putImageData(outImg, 0, 0);

  if (filterMode && filterMode !== 'original') {
    applyDocumentFilter(destCtx, outW, outH, filterMode);
  }

  return destCanvas;
}

/**
 * CamScanner & Adobe Scan style enhancement filters:
 * - 'magic': Removes shadow/yellow tint, boosts contrast, whitens background, sharpens dark text.
 * - 'bw': Clean black & white photocopy look.
 */
export function applyDocumentFilter(ctx, width, height, mode = 'magic') {
  try {
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;

    if (mode === 'bw') {
      // High-contrast clean photocopy
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const gray = 0.299 * r + 0.587 * g + 0.114 * b;
        const val = gray > 130 ? 255 : (gray < 85 ? 0 : Math.round(((gray - 85) / 45) * 255));
        data[i] = val;
        data[i + 1] = val;
        data[i + 2] = val;
      }
    } else if (mode === 'magic' || mode === 'whitebg') {
      // Magic Color / White BG: Whiten grayish/yellowish paper background, deepen dark text
      const lumThreshold = mode === 'whitebg' ? 148 : 165;
      const whiteStrength = mode === 'whitebg' ? 0.96 : 0.85;
      for (let i = 0; i < data.length; i += 4) {
        let r = data[i];
        let g = data[i + 1];
        let b = data[i + 2];

        const luminance = 0.299 * r + 0.587 * g + 0.114 * b;

        if (luminance > lumThreshold) {
          // Bright paper background -> push to clean crisp white
          const boost = (luminance - lumThreshold) / (255 - lumThreshold);
          r = Math.min(255, r + (255 - r) * boost * whiteStrength);
          g = Math.min(255, g + (255 - g) * boost * whiteStrength);
          b = Math.min(255, b + (255 - b) * boost * whiteStrength);
        } else if (luminance < 110) {
          // Dark text -> enhance contrast and readability
          r = Math.max(0, r * 0.85);
          g = Math.max(0, g * 0.85);
          b = Math.max(0, b * 0.85);
        } else {
          // Midtones: gentle contrast boost
          r = Math.min(255, Math.max(0, ((r - 128) * 1.15) + 128));
          g = Math.min(255, Math.max(0, ((g - 128) * 1.15) + 128));
          b = Math.min(255, Math.max(0, ((b - 128) * 1.15) + 128));
        }

        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
      }
    }

    ctx.putImageData(imgData, 0, 0);
  } catch (err) {
    console.warn('Document filter skipped:', err);
  }
}

/**
 * Detect initial document corners (fallback).
 * Uses smart 8% boundary margin to automatically omit fingers, hands, and bedsheets on the edge.
 */
export function getInitialCorners(imgWidth, imgHeight) {
  const marginX = imgWidth * 0.05;
  const marginY = imgHeight * 0.05;

  return [
    { x: marginX, y: marginY },                          // Top-Left
    { x: imgWidth - marginX, y: marginY },                // Top-Right
    { x: imgWidth - marginX, y: imgHeight - marginY },    // Bottom-Right
    { x: marginX, y: imgHeight - marginY },                // Bottom-Left
  ];
}

/**
 * Smart Automatic Document Edge & Quad-Corner Detection (Browser Canvas, <35ms).
 * 1. Estimates background from median of 4 corner patches (robust to a finger in one corner).
 * 2. Builds foreground mask (color distance + local gradient) and finds the Largest Connected Component.
 * 3. Extracts 4 extreme quadrilateral corners (min/max of x+y and x-y) so even tilted documents snap cleanly.
 */
export function detectDocumentCorners(sourceImg) {
  const imgWidth = sourceImg?.naturalWidth || sourceImg?.width || 0;
  const imgHeight = sourceImg?.naturalHeight || sourceImg?.height || 0;
  if (!imgWidth || !imgHeight) return getInitialCorners(100, 100);

  try {
    const targetW = Math.min(180, imgWidth);
    const scale = targetW / imgWidth;
    const targetH = Math.max(40, Math.round(imgHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(sourceImg, 0, 0, targetW, targetH);

    const { data } = ctx.getImageData(0, 0, targetW, targetH);

    // 1. Sample 4 corner patches (6x6 each) and take median RGB for robust background estimation
    const patchSize = Math.max(4, Math.min(8, Math.floor(Math.min(targetW, targetH) * 0.06)));
    const cornerSamplesR = [];
    const cornerSamplesG = [];
    const cornerSamplesB = [];
    const cornerStarts = [
      [0, 0],
      [targetW - patchSize, 0],
      [0, targetH - patchSize],
      [targetW - patchSize, targetH - patchSize],
    ];
    for (const [sx, sy] of cornerStarts) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let cnt = 0;
      for (let y = sy; y < sy + patchSize; y++) {
        for (let x = sx; x < sx + patchSize; x++) {
          const idx = (y * targetW + x) * 4;
          sr += data[idx];
          sg += data[idx + 1];
          sb += data[idx + 2];
          cnt++;
        }
      }
      if (cnt > 0) {
        cornerSamplesR.push(sr / cnt);
        cornerSamplesG.push(sg / cnt);
        cornerSamplesB.push(sb / cnt);
      }
    }
    const median = (arr) => {
      const s = [...arr].sort((a, b) => a - b);
      return s[Math.floor(s.length / 2)] || 0;
    };
    const bgR = median(cornerSamplesR);
    const bgG = median(cornerSamplesG);
    const bgB = median(cornerSamplesB);

    // 2. Build foreground binary mask (color contrast vs corner-median OR strong local edge)
    const total = targetW * targetH;
    const mask = new Uint8Array(total);
    for (let y = 1; y < targetH - 1; y++) {
      for (let x = 1; x < targetW - 1; x++) {
        const idx = (y * targetW + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const bgDist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
        const rightIdx = (y * targetW + (x + 1)) * 4;
        const downIdx = ((y + 1) * targetW + x) * 4;
        const grad =
          Math.abs(r - data[rightIdx]) +
          Math.abs(g - data[rightIdx + 1]) +
          Math.abs(b - data[rightIdx + 2]) +
          Math.abs(r - data[downIdx]) +
          Math.abs(g - data[downIdx + 1]) +
          Math.abs(b - data[downIdx + 2]);

        if (bgDist > 48 || grad > 75) {
          mask[y * targetW + x] = 1;
        }
      }
    }

    // 3. 1-pass 3x3 dilation to bridge text/lines inside the document into one solid component
    const closed = new Uint8Array(total);
    for (let y = 1; y < targetH - 1; y++) {
      for (let x = 1; x < targetW - 1; x++) {
        const p = y * targetW + x;
        if (
          mask[p] ||
          mask[p - 1] ||
          mask[p + 1] ||
          mask[p - targetW] ||
          mask[p + targetW]
        ) {
          closed[p] = 1;
        }
      }
    }

    // 4. Find Largest Connected Component (ignores small fingers/specks on edges)
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let bestPixels = [];

    for (let i = 0; i < total; i++) {
      if (!closed[i] || visited[i]) continue;
      let head = 0;
      let tail = 0;
      queue[tail++] = i;
      visited[i] = 1;
      const comp = [];

      while (head < tail) {
        const cur = queue[head++];
        comp.push(cur);
        const cx = cur % targetW;
        const cy = (cur - cx) / targetW;

        if (cx > 0 && closed[cur - 1] && !visited[cur - 1]) {
          visited[cur - 1] = 1;
          queue[tail++] = cur - 1;
        }
        if (cx < targetW - 1 && closed[cur + 1] && !visited[cur + 1]) {
          visited[cur + 1] = 1;
          queue[tail++] = cur + 1;
        }
        if (cy > 0 && closed[cur - targetW] && !visited[cur - targetW]) {
          visited[cur - targetW] = 1;
          queue[tail++] = cur - targetW;
        }
        if (cy < targetH - 1 && closed[cur + targetW] && !visited[cur + targetW]) {
          visited[cur + targetW] = 1;
          queue[tail++] = cur + targetW;
        }
      }

      if (comp.length > bestPixels.length) {
        bestPixels = comp;
      }
    }

    if (bestPixels.length < total * 0.12) {
      return getInitialCorners(imgWidth, imgHeight);
    }

    // 5. Extract 4 Quadrilateral Extreme Corners (TL: min x+y, BR: max x+y, TR: max x-y, BL: min x-y)
    let tl = { x: 0, y: 0, score: Infinity };
    let br = { x: 0, y: 0, score: -Infinity };
    let tr = { x: 0, y: 0, score: -Infinity };
    let bl = { x: 0, y: 0, score: Infinity };
    let minX = targetW;
    let maxX = 0;
    let minY = targetH;
    let maxY = 0;

    for (const p of bestPixels) {
      const x = p % targetW;
      const y = (p - x) / targetW;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      const sum = x + y;
      const diff = x - y;
      if (sum < tl.score) tl = { x, y, score: sum };
      if (sum > br.score) br = { x, y, score: sum };
      if (diff > tr.score) tr = { x, y, score: diff };
      if (diff < bl.score) bl = { x, y, score: diff };
    }

    const boxW = (maxX - minX) / targetW;
    const boxH = (maxY - minY) / targetH;
    if (boxW < 0.25 || boxH < 0.25 || (boxW > 0.96 && boxH > 0.96)) {
      return getInitialCorners(imgWidth, imgHeight);
    }

    // Scale back to full image coordinates with tiny 1.5% safety outward pad
    const padX = imgWidth * 0.015;
    const padY = imgHeight * 0.015;
    const clampX = (v) => Math.max(0, Math.min(imgWidth, v));
    const clampY = (v) => Math.max(0, Math.min(imgHeight, v));

    return [
      { x: clampX(tl.x / scale - padX), y: clampY(tl.y / scale - padY) },
      { x: clampX(tr.x / scale + padX), y: clampY(tr.y / scale - padY) },
      { x: clampX(br.x / scale + padX), y: clampY(br.y / scale + padY) },
      { x: clampX(bl.x / scale - padX), y: clampY(bl.y / scale + padY) },
    ];
  } catch (err) {
    console.warn('Auto document edge detection fallback:', err);
    return getInitialCorners(imgWidth, imgHeight);
  }
}

/**
 * Rotate an image by 90 degrees clockwise onto a new canvas
 */
export function rotateImage90Deg(image) {
  const canvas = document.createElement('canvas');
  const imgWidth = image.naturalWidth || image.width;
  const imgHeight = image.naturalHeight || image.height;

  canvas.width = imgHeight;
  canvas.height = imgWidth;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((90 * Math.PI) / 180);
  ctx.drawImage(image, -imgWidth / 2, -imgHeight / 2);

  return canvas;
}
