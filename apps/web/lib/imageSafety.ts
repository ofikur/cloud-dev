"use client";

/**
 * Lightweight on-device pixel exposure / skin-tone heuristic computed directly
 * on the downscaled thumbnail canvas prior to encryption and upload.
 *
 * This acts only as an advisory signal to flag potentially sensitive images
 * for blur protection and administrator review—never as an automated ban decision.
 */
export function estimateImageSkinExposure(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): number {
  if (width < 48 || height < 48) {
    return 0;
  }

  try {
    const { data } = ctx.getImageData(0, 0, width, height);
    const totalPixels = width * height;
    if (totalPixels === 0) return 0;

    const minX = Math.floor(width * 0.15);
    const maxX = Math.ceil(width * 0.85);
    const minY = Math.floor(height * 0.15);
    const maxY = Math.ceil(height * 0.85);

    let skinAll = 0;
    let skinCenter = 0;
    let centerPixels = 0;
    let nearWhiteOrGray = 0;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const a = data[idx + 3];

        if (a < 128) continue;

        const maxCh = Math.max(r, g, b);
        const minCh = Math.min(r, g, b);
        if (maxCh - minCh < 12 && (maxCh > 225 || maxCh < 35)) {
          nearWhiteOrGray++;
        }

        // Standard YCbCr skin-tone cluster with RGB ordering constraint
        const yVal = 0.299 * r + 0.587 * g + 0.114 * b;
        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

        const isSkin =
          yVal > 75 &&
          cb >= 77 &&
          cb <= 127 &&
          cr >= 133 &&
          cr <= 173 &&
          r > g &&
          r > b &&
          maxCh - minCh >= 15 &&
          Math.abs(r - g) >= 12;

        const inCenter = x >= minX && x <= maxX && y >= minY && y <= maxY;
        if (inCenter) centerPixels++;

        if (isSkin) {
          skinAll++;
          if (inCenter) skinCenter++;
        }
      }
    }

    // Ignore document/code screenshots predominantly composed of monochrome UI/text background
    if (nearWhiteOrGray / totalPixels > 0.72) {
      return 0;
    }

    const overallRatio = skinAll / totalPixels;
    const centerRatio = centerPixels > 0 ? skinCenter / centerPixels : overallRatio;
    const blended = Math.min(1, Number((centerRatio * 0.65 + overallRatio * 0.35).toFixed(3)));
    return blended;
  } catch {
    return 0;
  }
}
