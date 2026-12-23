// Instax Mini Polaroid generator (1080 x 1720 authentic 54x86mm proportion)
export const INSTAX_FRAMES = {
  white: { name: 'Белая', bg: '#f8f6f2', border: '#ece7df', ink: '#2c2520', sub: '#8a7e72' },
  cream: { name: 'Кремовая', bg: '#f2e8da', border: '#e3d5c1', ink: '#2c221b', sub: '#877463' },
  noir: { name: 'Чёрная', bg: '#191718', border: '#2c292b', ink: '#f2ebe2', sub: '#8d847c' },
};

export function renderInstaxCanvas({
  sourceCanvas,
  frameId = 'white',
  caption = '',
  showDate = true,
  isAsciiMode = true,
}) {
  const frame = INSTAX_FRAMES[frameId] || INSTAX_FRAMES.white;
  const W = 1080;
  const H = 1720;

  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const ctx = out.getContext('2d');

  // Outer Instax card body
  ctx.fillStyle = frame.bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle tactile paper grain
  ctx.save();
  ctx.globalAlpha = frameId === 'noir' ? 0.04 : 0.03;
  for (let i = 0; i < 4500; i++) {
    ctx.fillStyle = i % 2 ? '#ffffff' : '#000000';
    ctx.fillRect(Math.random() * W, Math.random() * H, 2, 2);
  }
  ctx.restore();

  // Photo window (authentic Instax Mini margins: side ~72px, top ~86px, wide bottom ~360px)
  const padX = 76;
  const padTop = 86;
  const photoW = W - padX * 2; // 928
  const photoH = 1236;         // ~3:4 ratio

  // Backing fill inside photo window
  ctx.fillStyle = isAsciiMode ? '#0c0b0d' : '#171516';
  ctx.fillRect(padX, padTop, photoW, photoH);

  // Center-crop / cover source canvas cleanly into the photo window
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;
  const sRatio = sw / sh;
  const dRatio = photoW / photoH;

  let sx = 0, sy = 0, sWidth = sw, sHeight = sh;
  if (sRatio > dRatio) {
    sWidth = sh * dRatio;
    sx = (sw - sWidth) * 0.5;
  } else {
    sHeight = sw / dRatio;
    sy = (sh - sHeight) * 0.5;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(padX, padTop, photoW, photoH);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceCanvas, sx, sy, sWidth, sHeight, padX, padTop, photoW, photoH);

  // Subtle warm film vignette inside photo
  const vig = ctx.createRadialGradient(
    padX + photoW / 2, padTop + photoH / 2, photoW * 0.32,
    padX + photoW / 2, padTop + photoH / 2, photoH * 0.68
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = vig;
  ctx.fillRect(padX, padTop, photoW, photoH);
  ctx.restore();

  // Subtle recessed inner border (signature glossy Instax pocket shadow)
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
  ctx.lineWidth = 3;
  ctx.strokeRect(padX + 1.5, padTop + 1.5, photoW - 3, photoH - 3);

  // Handwritten caption & date on the wide bottom chin
  const chinTop = padTop + photoH;
  const chinH = H - chinTop;
  const centerY = chinTop + chinH * 0.46;

  if (caption.trim()) {
    ctx.fillStyle = frame.ink;
    ctx.font = '500 62px "Caveat", cursive, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(caption.trim().slice(0, 38), W / 2, showDate ? centerY - 22 : centerY);
  }

  if (showDate) {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yy = String(now.getFullYear());
    const dateStr = `${dd}.${mm}.${yy}`;

    ctx.fillStyle = frame.sub;
    ctx.font = '400 26px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(dateStr, W / 2, caption.trim() ? centerY + 46 : centerY);
  }

  return out;
}

export async function downloadOrShareInstax(canvas, filename = 'flora-export.png', preferShare = false) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png', 1.0));
  if (!blob) return 'error';

  if (preferShare && navigator.share && navigator.canShare) {
    const file = new File([blob], filename, { type: 'image/png' });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'flora' });
        return 'shared';
      } catch {
        return 'cancelled';
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return 'downloaded';
}
