import { ApiError } from '../api/errors';
import type { BookDto, QuoteDto, ReviewDto, SessionDto, SyncSnapshot } from '../api/types';
import type { RecordRepository } from '../db/repository';
import type { SyncRejection } from '../db/schema';
import { recordUploadRetryDelay } from '../domain/recordUploadRetry';
import { bookDto, quoteDto, reviewDto, sessionDto, snapshotRecords } from './serialization';

export interface SyncTransport {
    putBook(body: BookDto): Promise<BookDto | void>;
    putSession(body: SessionDto): Promise<SessionDto | void>;
    putReview(body: ReviewDto): Promise<ReviewDto | void>;
    putQuote(body: QuoteDto): Promise<unknown>;
    snapshot(): Promise<SyncSnapshot>;
}
export type SyncState = { status: 'idle' | 'syncing' | 'offline' | 'reauthentication-required' | 'error'; failedCount: number; error?: unknown };

/** NFR-04~06: 한 엔진의 복원과 업로드는 직렬 실행하며 실패 행은 삭제하지 않는다. */
export function createSyncEngine(repository: RecordRepository, transport: SyncTransport, online: () => Promise<boolean>) {
    let state: SyncState = { status: 'idle', failedCount: 0 };
    const failedRows = new Set<string>();
    let invalidSnapshotCount = 0;
    const listeners = new Set<() => void>();
    // 라운지처럼 서버의 공개 감상을 보여 주는 화면이 다시 받아 오도록, 감상을 보낸 실행이 끝나면 알린다.
    const reviewListeners = new Set<() => void>();
    let reviewsUploaded = false;
    const setState = (next: Omit<SyncState, 'failedCount'>) => {
        state = { ...next, failedCount: failedRows.size + invalidSnapshotCount + repository.reviews.conflicts().length };
        listeners.forEach(listener => listener());
    };
    let active: Promise<void> | undefined;
    let pending = false;
    let restore = false;
    let stopped = false;
    let loginRequired = false;
    let uploadFailures = 0;
    let uploadRetryTimer: ReturnType<typeof setTimeout> | undefined;
    const checkStopped = () => { if (stopped) throw new Error('동기화가 중지되었어요.'); };
    const isRetryableUploadError = (error: unknown) => error instanceof ApiError && (
        error.kind !== 'offline' && (error.kind === 'network' || error.kind === 'timeout' || (error.status ?? 0) >= 500)
    );
    const stopsUpload = (error: unknown) => isRetryableUploadError(error) || (
        error instanceof ApiError && (error.kind === 'unauthorized' || error.kind === 'offline' || error.status === 401)
    );
    async function attempt(key: string, work: () => Promise<void>, row?: Omit<SyncRejection, 'key' | 'message'>) {
        if (row && repository.syncRejections.list().some(issue => issue.key === key && issue.localVersion === row.localVersion)) {
            failedRows.add(key);
            return;
        }
        try {
            await work(); failedRows.delete(key);
            if (row) repository.syncRejections.clear(key);
        } catch (error) {
            failedRows.add(key);
            if (row && error instanceof ApiError && error.status === 400) {
                repository.syncRejections.save({ ...row, key, message: error.message });
            }
            if (stopsUpload(error) || stopped) throw error;
        }
    }
    async function upload() {
        async function sendBook(id: string) {
            const row = repository.books.get(id, true);
            if (!row) return;
            checkStopped();
            const saved = await transport.putBook(bookDto(row));
            if (!stopped) {
                if (saved?.deleted) {
                    const snapshot = snapshotRecords({ books: [saved], sessions: [], reviews: [], quotes: [] });
                    if (saved.id !== row.id || snapshot.skippedCount || !snapshot.books[0]) {
                        throw new Error('서버의 책 응답을 확인할 수 없어요.');
                    }
                    repository.acceptDeletedBook(snapshot.books[0]);
                } else repository.books.markSynced(row.id, row.localVersion);
                failedRows.delete(`book:${row.id}`);
            }
        }
        for (const row of repository.books.list({ includeDeleted: true, syncPending: true })) {
            // 쪽수 축소를 막는 이전 세션을 먼저 삭제하고 기존 400도 다시 평가한다.
            if (!row.deleted) {
                for (const session of repository.sessions.list({ bookId: row.id, includeDeleted: true, syncPending: true })) {
                    if (!session.deleted || Math.max(session.startPage, session.endPage ?? 0) <= row.totalPages) continue;
                    await attempt(`session:${session.id}`, async () => {
                        checkStopped();
                        const saved = await transport.putSession(sessionDto(session));
                        if (stopped) return;
                        repository.sessions.acknowledge(session, saved);
                        repository.syncRejections.clear(`book:${row.id}`);
                    });
                }
            }
            await attempt(`book:${row.id}`, () => sendBook(row.id), {
                kind: 'book', recordId: row.id, bookId: row.id, localVersion: row.localVersion,
            });
        }
        async function sendWithParent<T>(bookId: string, put: () => Promise<T>): Promise<T | undefined> {
            checkStopped();
            try { return await put(); } catch (error) {
                if (!(error instanceof ApiError) || error.status !== 409 || error.code !== 'BOOK_NOT_SYNCED') throw error;
                // 서버에 없는 부모는 로컬 완료 여부와 무관하게 다시 전송한다.
                await sendBook(bookId);
                checkStopped();
                if (!repository.books.get(bookId)) return undefined;
                return put();
            }
        }
        async function sendChildren<T extends { id: string; bookId: string; localVersion: number; deleted: boolean }>(
            kind: string,
            entity: { list(options: { includeDeleted: boolean; syncPending: boolean }): T[]; markSynced(id: string, version: number): void },
            put: (row: T) => Promise<unknown>,
        ) {
            for (const row of entity.list({ includeDeleted: true, syncPending: true })) {
                if (!row.deleted && !repository.books.get(row.bookId)) continue;
                if (repository.syncRejections.list().some(issue => issue.kind === 'book' && issue.recordId === row.bookId)) continue;
                await attempt(`${kind}:${row.id}`, async () => {
                    await sendWithParent(row.bookId, () => put(row));
                    if (!stopped) entity.markSynced(row.id, row.localVersion);
                }, kind === 'session' ? { kind: 'session', recordId: row.id, bookId: row.bookId, localVersion: row.localVersion } : undefined);
            }
        }
        for (const row of repository.sessions.list({ includeDeleted: true, syncPending: true })) {
            if (!row.deleted && !repository.books.get(row.bookId)) continue;
            if (repository.syncRejections.list().some(issue => issue.kind === 'book' && issue.recordId === row.bookId)) continue;
            await attempt(`session:${row.id}`, async () => {
                const saved = await sendWithParent(row.bookId, () => transport.putSession(sessionDto(row)));
                if (!stopped) repository.sessions.acknowledge(row, saved);
            }, { kind: 'session', recordId: row.id, bookId: row.bookId, localVersion: row.localVersion });
        }
        for (const row of repository.reviews.list({ includeDeleted: true, syncPending: true })) {
            if (!row.deleted && !repository.books.get(row.bookId)) continue;
            if (repository.syncRejections.list().some(issue => issue.kind === 'book' && issue.recordId === row.bookId)) continue;
            if (row.conflict) continue;
            await attempt(`review:${row.id}`, async () => {
                try {
                    const saved = await sendWithParent(row.bookId, () => transport.putReview(reviewDto(row)));
                    if (!stopped) { repository.reviews.acknowledge(row, saved?.version ?? row.serverVersion); reviewsUploaded = true; }
                } catch (error) {
                    if (!(error instanceof ApiError) || error.status !== 409 || error.code !== 'REVIEW_VERSION_CONFLICT' || stopped) throw error;
                    repository.reviews.markConflict(row.id);
                }
            });
        }
        await sendChildren('quote', repository.quotes, row => transport.putQuote(quoteDto(row)));
    }
    async function loadConflictReviews() {
        const unresolved = repository.reviews.conflicts().filter(row => row.conflict?.latest === undefined);
        if (!unresolved.length || stopped) return;
        const snapshot = await transport.snapshot();
        if (stopped) return;
        const reviews = new Map(snapshotRecords(snapshot).reviews.map(row => [row.id, row]));
        const serverIds = new Set(snapshot.reviews.map(row => row.id));
        for (const row of unresolved) {
            const latest = reviews.get(row.id);
            if (!serverIds.has(row.id) || latest?.deleted) {
                repository.reviews.setConflictLatest(row.id, null);
            } else if (latest && latest.serverVersion !== null) {
                repository.reviews.setConflictLatest(row.id, {
                    oneLine: latest.oneLine, body: latest.body, visibility: latest.visibility, version: latest.serverVersion,
                });
            }
        }
    }
    async function run() {
        let uploading = false;
        try {
            if (!pending || stopped || loginRequired) return;
            if (!await online()) throw new ApiError('offline', 'OFFLINE', '인터넷 연결을 확인해 주세요.');
            while (pending && !stopped && !loginRequired) {
                pending = false;
                setState({ status: 'syncing' });
                let restoreError: unknown;
                if (restore) {
                    try {
                        const snapshot = snapshotRecords(await transport.snapshot());
                        if (stopped) return;
                        repository.restoreSnapshot(snapshot);
                        invalidSnapshotCount = snapshot.skippedCount;
                        restore = false;
                    } catch (error) {
                        if (error instanceof ApiError && (error.kind === 'unauthorized' || error.status === 401)) throw error;
                        restoreError = error;
                    }
                }
                uploading = true;
                await upload();
                uploading = false;
                uploadFailures = 0;
                await loadConflictReviews();
                if (!stopped) setState({ status: restoreError || failedRows.size || invalidSnapshotCount || repository.reviews.conflicts().length ? 'error' : 'idle', error: restoreError });
                // 복원 알림은 다음 업로드를 예약할 수 있지만 복원 실패 자체는 즉시 반복하지 않는다.
            }
        } catch (error) {
            if (stopped) return;
            pending = false;
            loginRequired = error instanceof ApiError && (error.kind === 'unauthorized' || error.status === 401);
            if (uploading && !loginRequired && isRetryableUploadError(error)) {
                // 다음 시도에서 현재 로컬 버전과 연결 상태를 다시 확인한다.
                uploadRetryTimer = setTimeout(() => { void request(); }, recordUploadRetryDelay(++uploadFailures));
            } else {
                uploadFailures = 0;
            }
            setState({ status: loginRequired ? 'reauthentication-required' : error instanceof ApiError && error.kind === 'offline' ? 'offline' : 'error', error });
        } finally {
            // 중간에 멈춰도 이미 보낸 감상은 서버에 반영됐으므로 한 실행에 한 번 알린다.
            if (reviewsUploaded && !stopped) { reviewsUploaded = false; reviewListeners.forEach(listener => listener()); }
        }
    }
    function request(afterLogin = false): Promise<void> {
        if (stopped) return Promise.resolve();
        if (afterLogin) { restore = true; loginRequired = false; }
        if (loginRequired) return Promise.resolve();
        clearTimeout(uploadRetryTimer);
        uploadRetryTimer = undefined;
        pending = true;
        if (!active) {
            failedRows.clear();
            function finish(): Promise<void> | void {
                if (pending && !stopped && !loginRequired) return run().then(finish);
                active = undefined;
            }
            // active를 먼저 할당해 상태 구독자가 재진입해도 같은 작업을 기다리게 한다.
            active = Promise.resolve().then(run).then(finish);
        }
        return active;
    }
    return {
        sync: () => request(), afterLogin: () => request(true),
        getState: () => state,
        subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
        /** #91: 감상(수정·삭제·공개 범위 변경)을 서버에 보낸 동기화 실행이 끝날 때마다 알린다. */
        subscribeReviewUploads(listener: () => void) { reviewListeners.add(listener); return () => { reviewListeners.delete(listener); }; },
        stop() {
            stopped = true;
            clearTimeout(uploadRetryTimer);
            listeners.clear();
            reviewListeners.clear();
        },
    };
}
export type SyncEngine = ReturnType<typeof createSyncEngine>;
