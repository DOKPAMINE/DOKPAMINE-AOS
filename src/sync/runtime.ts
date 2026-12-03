import NetInfo from '@react-native-community/netinfo';
import { Alert, AppState } from 'react-native';
import { isOnline, isOnlineState } from '../api/connectivity';
import { putBook, putQuote, putReview, putSession, syncSnapshot } from '../api/endpoints';
import { allowCatalogRetry, refreshFromCatalog, type CatalogRefreshResult } from '../books/coverRefresh';
import type { RecordRepository } from '../db/repository';
import { createSyncEngine, type SyncEngine, type SyncState } from './engine';

let engine: SyncEngine | undefined;
let repository: RecordRepository | undefined;
let engineToken: string | undefined;
let initialRestore: Promise<void> | undefined;
let cleanup: (() => void) | undefined;
const listeners = new Set<() => void>();
const idleState: SyncState = { status: 'idle', failedCount: 0 };
export const getSyncState = (): SyncState => engine?.getState() ?? idleState;
export function subscribeSyncState(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
const reviewListeners = new Set<() => void>();
/** #91: 감상을 서버에 보낸 동기화가 끝나면 알린다. 계정이 바뀌어 엔진을 새로 만들어도 구독은 유지된다. */
export function subscribeReviewsSynced(listener: () => void) {
    reviewListeners.add(listener);
    return () => { reviewListeners.delete(listener); };
}

/** DB 준비 후 한 번 연결한다. 개인 기록 변경·앱 활성화·연결 복구에 전송을 예약한다. */
export function startRecordSync(records: RecordRepository, accessToken: string): SyncEngine {
    if (!accessToken) throw new Error('로그인이 필요해요.');
    if (engine && repository === records && engineToken === accessToken) return engine;
    stopRecordSync();
    repository = records;
    engineToken = accessToken;
    const controller = new AbortController();
    const options = { accessToken, signal: controller.signal };
    const current = createSyncEngine(records, {
        putBook: body => putBook(body, options), putSession: body => putSession(body, options),
        putReview: body => putReview(body, options), putQuote: body => putQuote(body, options),
        snapshot: () => syncSnapshot(options),
    }, isOnline);
    engine = current;
    async function trigger() {
        if (engine !== current) return;
        await current.sync();
    }
    let catalogRun: Promise<CatalogRefreshResult> | undefined;
    let catalogRetryTimer: ReturnType<typeof setTimeout> | undefined;
    // FR-01 / S-30: 앱 시작(복원 이후)·앱 활성화·연결 복구 때 빈 표지·책등을 채우고,
    // 오프라인에서 직접 입력한 책은 ISBN 조회 결과로 책 정보를 바꾼 뒤 안내한다.
    // 일시적으로 실패한 책이 있으면 정해진 간격 뒤에 다시 조회한다.
    function refreshCovers() {
        if (engine !== current) return;
        const run = refreshFromCatalog(records);
        // 진행 중인 조회에 합류한 호출은 안내와 재시도 예약을 중복하지 않는다.
        if (run === catalogRun) return;
        catalogRun = run;
        void run.then(({ updatedTitles, retryAfterMs }) => {
            if (engine !== current) return;
            clearTimeout(catalogRetryTimer);
            catalogRetryTimer = retryAfterMs === null ? undefined : setTimeout(refreshCovers, retryAfterMs);
            if (updatedTitles.length === 0) return;
            Alert.alert('책 정보를 ISBN으로 채웠어요',
                `오프라인에서 직접 입력한 책의 정보를 ISBN 조회 결과로 바꿨어요.\n\n${updatedTitles.map(title => `· ${title}`).join('\n')}`);
        }).catch(() => undefined);
    }
    // 다시 연결되거나 앱으로 돌아오면 일시적 실패 기록을 지우고 바로 다시 조회한다.
    function retryCovers() {
        if (engine !== current) return;
        allowCatalogRetry();
        refreshCovers();
    }
    initialRestore = current.afterLogin();
    void initialRestore.then(refreshCovers, refreshCovers);
    const unsubscribeState = current.subscribe(() => listeners.forEach(listener => listener()));
    const unsubscribeReviews = current.subscribeReviewUploads(() => reviewListeners.forEach(listener => listener()));
    const unsubscribeRecords = records.subscribe(() => { void trigger(); });
    let connected = false;
    let reachable = false;
    const unsubscribeNetwork = NetInfo.addEventListener(state => {
        const next = isOnlineState(state);
        // FR-01: 연결 직후에는 인터넷 확인 전(null)이라 조회가 실패할 수 있어, 확인(true)되면 한 번 더 조회한다.
        const nextReachable = next && state.isInternetReachable === true;
        if (next && !connected) { void trigger(); retryCovers(); }
        else if (nextReachable && !reachable) retryCovers();
        connected = next;
        reachable = nextReachable;
    });
    const appSubscription = AppState.addEventListener('change', state => {
        if (state === 'active') { void trigger(); retryCovers(); }
    });
    cleanup = () => {
        controller.abort(); clearTimeout(catalogRetryTimer);
        unsubscribeState(); unsubscribeReviews(); unsubscribeRecords(); unsubscribeNetwork(); appSubscription.remove();
    };
    return current;
}

/** 로그인 토큰 저장 이후 호출한다. 오프라인이면 복원 요청을 다음 연결까지 유지한다. */
export async function syncAfterLogin(records: RecordRepository, accessToken: string): Promise<void> {
    startRecordSync(records, accessToken);
    await initialRestore;
}

/** 명시적 로그아웃에서 호출한다. 이미 진행 중인 요청의 완료로 로컬 대기를 해제하지 않는다. */
export function stopRecordSync(): void {
    cleanup?.();
    cleanup = undefined;
    engine?.stop();
    engine = undefined;
    repository = undefined;
    engineToken = undefined;
    initialRestore = undefined;
    listeners.forEach(listener => listener());
}
