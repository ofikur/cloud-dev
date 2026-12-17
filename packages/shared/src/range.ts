export interface ParsedRange {
  start: number;
  end: number;
  isPartial: boolean;
}

export interface ChunkSliceItem {
  chunkIndex: number;
  /** Inclusive byte offset within this chunk's decrypted plaintext. */
  sliceStart: number;
  /** Inclusive byte offset within this chunk's decrypted plaintext. */
  sliceEnd: number;
}

/**
 * Parses a single HTTP `Range: bytes=start-end` header against a known total file size.
 * Returns `null` when the range is syntactically invalid or unsatisfiable.
 */
export function parseHttpRange(
  rangeHeader: string | null,
  totalSize: number,
): ParsedRange | null {
  if (totalSize <= 0) {
    return rangeHeader ? null : { start: 0, end: -1, isPartial: false };
  }
  if (!rangeHeader) {
    return { start: 0, end: totalSize - 1, isPartial: false };
  }

  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return null;

  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return null;

  let start: number;
  let end: number;

  if (!rawStart && rawEnd) {
    // Suffix range: bytes=-500 (last 500 bytes)
    const suffixLength = Number(rawEnd);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return null;
    start = Math.max(0, totalSize - suffixLength);
    end = totalSize - 1;
  } else if (rawStart && !rawEnd) {
    start = Number(rawStart);
    end = totalSize - 1;
  } else {
    start = Number(rawStart);
    end = Math.min(Number(rawEnd), totalSize - 1);
  }

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start >= totalSize ||
    end < start
  ) {
    return null;
  }

  return { start, end, isPartial: true };
}

/**
 * Computes which fixed-size chunks (and byte slices inside each) cover `[start, end]`.
 */
export function computeChunkSlicePlan(
  start: number,
  end: number,
  chunkSize: number,
): ChunkSliceItem[] {
  if (end < start || chunkSize <= 0) return [];

  const firstChunk = Math.floor(start / chunkSize);
  const lastChunk = Math.floor(end / chunkSize);
  const plan: ChunkSliceItem[] = [];

  for (let idx = firstChunk; idx <= lastChunk; idx++) {
    const chunkOrigin = idx * chunkSize;
    const chunkCeiling = chunkOrigin + chunkSize - 1;
    const sliceStart = Math.max(start, chunkOrigin) - chunkOrigin;
    const sliceEnd = Math.min(end, chunkCeiling) - chunkOrigin;
    plan.push({
      chunkIndex: idx,
      sliceStart,
      sliceEnd,
    });
  }

  return plan;
}
