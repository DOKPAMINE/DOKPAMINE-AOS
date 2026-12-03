const RECORD_UPLOAD_RETRY_DELAYS_MS = [5_000, 10_000, 20_000, 40_000, 60_000];

/** NFR-06: 연속 실패 시 간격을 늘리고 최대 1분으로 제한한다. */
export function recordUploadRetryDelay(consecutiveFailures: number): number {
    const index = Math.min(consecutiveFailures - 1, RECORD_UPLOAD_RETRY_DELAYS_MS.length - 1);
    return RECORD_UPLOAD_RETRY_DELAYS_MS[index];
}
