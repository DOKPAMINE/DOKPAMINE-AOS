import { isOnline } from '../api/connectivity';
import { catalogIsbn } from '../api/endpoints';
import { ApiError } from '../api/errors';
import type { CatalogBook } from '../api/types';
import type { RecordRepository } from '../db/repository';
import { normalizeIsbn } from '../domain/bookAddRules';
import {
    booksNeedingCatalog, fillFromCatalog, isFinalCatalogFailure, nextCatalogRetry, type CatalogRetryState,
} from '../domain/coverRefreshRules';

/** retryAfterMs: 일시적으로 실패한 책을 다시 조회할 때까지 남은 시간. 다시 조회할 책이 없으면 null이다. */
export type CatalogRefreshResult = { filled: number; updatedTitles: string[]; retryAfterMs: number | null };

// 조회에 성공했거나 다시 조회해도 같은 결과인 책(404·400)은 앱이 켜져 있는 동안 다시 조회하지 않는다.
const settled = new Set<string>();
// FR-01 / NFR-06: 연결 직후 네트워크 오류처럼 일시적으로 실패한 책은 간격을 두고 몇 번 더 조회한다.
const retries = new Map<string, CatalogRetryState>();
let running: Promise<CatalogRefreshResult> | null = null;

/**
 * FR-01 / NFR-06 / S-30: 온라인이면 ISBN으로 다시 조회해 빈 표지·책등·상품 링크를 채우고,
 * 오프라인에서 직접 입력한 조회 대기 책은 책 정보도 조회 결과로 바꾼다.
 * 바뀐 책은 동기화 대기로 저장되어 서버에 전송된다. 오류로 끝나지 않는다.
 */
export function refreshFromCatalog(
    repository: RecordRepository,
    lookup: (isbn: string) => Promise<CatalogBook> = catalogIsbn,
    online: () => Promise<boolean> = isOnline,
    now: () => number = Date.now,
): Promise<CatalogRefreshResult> {
    running ??= run(repository, lookup, online, now).finally(() => { running = null; });
    return running;
}

/**
 * 다시 연결되거나 앱이 활성화되면 일시적 실패 기록을 지워 바로 다시 조회할 수 있게 한다.
 * 성공했거나 책 정보가 없던 책은 그대로 건너뛴다.
 */
export function allowCatalogRetry() {
    retries.clear();
}

function skippedBooks(at: number): Set<string> {
    const skipped = new Set(settled);
    for (const [id, retry] of retries) if (retry.nextAt === null || retry.nextAt > at) skipped.add(id);
    return skipped;
}

function nextRetryAfter(at: number): number | null {
    let earliest: number | null = null;
    for (const { nextAt } of retries.values()) {
        if (nextAt !== null && nextAt > at && (earliest === null || nextAt < earliest)) earliest = nextAt;
    }
    return earliest === null ? null : earliest - at;
}

async function run(
    repository: RecordRepository,
    lookup: (isbn: string) => Promise<CatalogBook>,
    online: () => Promise<boolean>,
    now: () => number,
): Promise<CatalogRefreshResult> {
    const result: CatalogRefreshResult = { filled: 0, updatedTitles: [], retryAfterMs: null };
    try {
        if (!await online()) return result;
        for (const book of booksNeedingCatalog(repository.books.list(), skippedBooks(now()))) {
            let found: CatalogBook;
            try {
                found = await lookup(normalizeIsbn(book.isbn ?? '') ?? book.isbn ?? '');
            } catch (error) {
                if (error instanceof ApiError && isFinalCatalogFailure(error.status)) {
                    settled.add(book.id);
                    retries.delete(book.id);
                } else {
                    // 조회 대기는 그대로 남기고 간격을 두고 다시 조회한다.
                    retries.set(book.id, nextCatalogRetry(retries.get(book.id), now()));
                }
                continue;
            }
            settled.add(book.id);
            retries.delete(book.id);
            try {
                const latest = repository.books.get(book.id);
                if (!latest) continue;
                // D7: 전체 쪽수는 읽은 쪽과 기존 독서 기록의 쪽보다 작아지지 않게 한다.
                const minPages = repository.sessions.list({ bookId: book.id })
                    .reduce((max, session) => Math.max(max, session.startPage, session.endPage ?? 0), latest.currentPage);
                const fill = fillFromCatalog(latest, found, minPages);
                if (!fill) continue;
                repository.books.save({ ...latest, ...fill.changes });
                result.filled++;
                if (fill.infoUpdated) result.updatedTitles.push(fill.changes.title ?? latest.title);
            } catch {
                // 이 책을 저장하지 못해도 다른 책은 계속 채운다(조회 대기는 다음에 앱을 다시 켰을 때 채운다).
            }
        }
    } catch {
        // 저장소를 읽지 못하면 이번 실행은 건너뛴다.
    }
    result.retryAfterMs = nextRetryAfter(now());
    return result;
}

/** 테스트에서 실행 기록을 비운다. */
export function resetCatalogRefresh() {
    settled.clear();
    retries.clear();
    running = null;
}
