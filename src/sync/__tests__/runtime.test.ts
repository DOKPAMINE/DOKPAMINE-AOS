import NetInfo from '@react-native-community/netinfo';
import { Alert, AppState, type AppStateStatus } from 'react-native';
import * as endpoints from '../../api/endpoints';
import { allowCatalogRetry, refreshFromCatalog, type CatalogRefreshResult } from '../../books/coverRefresh';
import type { RecordRepository } from '../../db/repository';
import { createSyncEngine } from '../engine';
import { startRecordSync, stopRecordSync, subscribeReviewsSynced, syncAfterLogin } from '../runtime';

jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: jest.fn() } }));
jest.mock('../engine', () => ({ createSyncEngine: jest.fn() }));
jest.mock('../../books/coverRefresh', () => ({ refreshFromCatalog: jest.fn(), allowCatalogRetry: jest.fn() }));

const sync = jest.fn().mockResolvedValue(undefined);
const afterLogin = jest.fn().mockResolvedValue(undefined);
const stop = jest.fn();
const networkRemove = jest.fn();
const appRemove = jest.fn();
const recordRemove = jest.fn();
const reviewRemove = jest.fn();
let reviewUpload: () => void;
const subscribe = jest.fn((_listener: () => void) => recordRemove);
const records = { subscribe } as unknown as RecordRepository;
let networkChange: (state: { isConnected: boolean; isInternetReachable: boolean | null }) => void;
let appChange: (state: AppStateStatus) => void;
const tick = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
const refreshed = (result: Partial<CatalogRefreshResult> = {}): CatalogRefreshResult => ({ filled: 0, updatedTitles: [], retryAfterMs: null, ...result });
beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(refreshFromCatalog).mockImplementation(() => Promise.resolve(refreshed()));
    jest.mocked(createSyncEngine).mockReturnValue({ sync, afterLogin, stop, getState: () => ({ status: 'idle', failedCount: 0 }), subscribe: () => jest.fn(),
        subscribeReviewUploads: listener => { reviewUpload = listener; return reviewRemove; } });
    jest.mocked(NetInfo.addEventListener).mockImplementation(listener => { networkChange = listener as typeof networkChange; return networkRemove; });
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => { appChange = listener; return { remove: appRemove }; });
});
afterEach(() => { stopRecordSync(); jest.useRealTimers(); jest.restoreAllMocks(); });

test('NFR-05·06 S-80 앱 활성화·연결 복구·개인 기록 저장 시 전송을 예약해요', async () => {
    startRecordSync(records, 'test-token');
    await tick();
    expect(afterLogin).toHaveBeenCalledTimes(1);
    networkChange({ isConnected: false, isInternetReachable: false });
    await tick();
    expect(sync).not.toHaveBeenCalled();
    networkChange({ isConnected: true, isInternetReachable: true });
    await tick();
    expect(sync).toHaveBeenCalledTimes(1);
    networkChange({ isConnected: true, isInternetReachable: true });
    appChange('background');
    await tick();
    expect(sync).toHaveBeenCalledTimes(1);
    appChange('active');
    await tick();
    expect(sync).toHaveBeenCalledTimes(2);
    subscribe.mock.calls[0][0]();
    await tick();
    expect(sync).toHaveBeenCalledTimes(3);
});

test('NFR-05 S-02 로그인 토큰 저장 후 복원을 요청하고 로그아웃에서 구독을 해제해요', async () => {
    startRecordSync(records, 'test-token');
    await tick();
    startRecordSync(records, 'test-token');
    expect(NetInfo.addEventListener).toHaveBeenCalledTimes(1);
    await syncAfterLogin(records, 'test-token');
    expect(afterLogin).toHaveBeenCalledTimes(1);
    stopRecordSync();
    expect(networkRemove).toHaveBeenCalledTimes(1);
    expect(appRemove).toHaveBeenCalledTimes(1);
    expect(recordRemove).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
    // 같은 앱에서 재로그인하면 같은 저장소에 새 엔진과 이벤트 구독을 연결한다.
    await syncAfterLogin(records, 'new-token');
    expect(createSyncEngine).toHaveBeenCalledTimes(2);
    expect(afterLogin).toHaveBeenCalledTimes(2);
});

test('NFR-05 S-02 로그인 전에는 기기 대기 기록을 서버로 전송하지 않아요', async () => {
    expect(() => startRecordSync(records, '')).toThrow('로그인이 필요해요.');
    await tick();
    expect(sync).not.toHaveBeenCalled();
    expect(afterLogin).not.toHaveBeenCalled();
});

test('FR-10 NFR-05 S-02 계정 전환은 이전 토큰에 고정한 요청을 취소하고 새 엔진을 만들어요', async () => {
    startRecordSync(records, 'account-a-token');
    const transportA = jest.mocked(createSyncEngine).mock.calls[0][1];
    // 전송 함수가 API 경계에 넘기는 토큰과 취소 신호를 검사한다.
    const api = jest.spyOn(endpoints, 'syncSnapshot').mockResolvedValue({ books: [], sessions: [], reviews: [], quotes: [] });
    await transportA.snapshot();
    const options = api.mock.calls[0][0] as { accessToken: string; signal: AbortSignal };
    expect(options.accessToken).toBe('account-a-token');
    startRecordSync(records, 'account-b-token');
    expect(options.signal.aborted).toBe(true);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(afterLogin).toHaveBeenCalledTimes(2);
});

test('#91 감상을 보낸 동기화가 끝나면 구독자에게 알리고, 로그아웃하면 엔진 구독을 해제해요', () => {
    const listener = jest.fn();
    const unsubscribe = subscribeReviewsSynced(listener);
    startRecordSync(records, 'test-token');
    reviewUpload();
    expect(listener).toHaveBeenCalledTimes(1);
    stopRecordSync();
    expect(reviewRemove).toHaveBeenCalledTimes(1);
    unsubscribe();
    startRecordSync(records, 'test-token');
    reviewUpload();
    expect(listener).toHaveBeenCalledTimes(1);
});

test('FR-01 NFR-06 연결 직후 인터넷 확인 전에 조회가 실패해도 인터넷이 확인되면 ISBN 조회를 다시 해요', async () => {
    startRecordSync(records, 'test-token');
    await tick();
    jest.mocked(refreshFromCatalog).mockClear();
    networkChange({ isConnected: false, isInternetReachable: false });
    await tick();
    expect(refreshFromCatalog).not.toHaveBeenCalled();
    // Android는 연결 직후 인터넷 확인 전(null) 상태를 먼저 알린다.
    networkChange({ isConnected: true, isInternetReachable: null });
    await tick();
    expect(allowCatalogRetry).toHaveBeenCalledTimes(1);
    expect(refreshFromCatalog).toHaveBeenCalledTimes(1);
    networkChange({ isConnected: true, isInternetReachable: true });
    await tick();
    expect(allowCatalogRetry).toHaveBeenCalledTimes(2);
    expect(refreshFromCatalog).toHaveBeenCalledTimes(2);
    networkChange({ isConnected: true, isInternetReachable: true });
    await tick();
    expect(refreshFromCatalog).toHaveBeenCalledTimes(2);
    appChange('active');
    await tick();
    expect(allowCatalogRetry).toHaveBeenCalledTimes(3);
    expect(refreshFromCatalog).toHaveBeenCalledTimes(3);
});

test('FR-01 NFR-06 일시적으로 실패한 ISBN 조회는 알려 준 시간 뒤 다시 하고 로그아웃하면 예약을 취소해요', async () => {
    jest.useFakeTimers();
    jest.mocked(refreshFromCatalog)
        .mockImplementationOnce(() => Promise.resolve(refreshed({ retryAfterMs: 5_000 })))
        .mockImplementationOnce(() => Promise.resolve(refreshed({ retryAfterMs: 15_000 })));
    startRecordSync(records, 'test-token');
    await tick();
    expect(refreshFromCatalog).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(4_999);
    expect(refreshFromCatalog).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1);
    expect(refreshFromCatalog).toHaveBeenCalledTimes(2);
    await tick();
    stopRecordSync();
    jest.advanceTimersByTime(60_000);
    expect(refreshFromCatalog).toHaveBeenCalledTimes(2);
});

test('FR-01 S-23 진행 중인 ISBN 조회에 다시 합류해도 책 정보 안내는 한 번만 보여요', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const run = Promise.resolve(refreshed({ filled: 1, updatedTitles: ['데미안'] }));
    jest.mocked(refreshFromCatalog).mockImplementation(() => run);
    startRecordSync(records, 'test-token');
    networkChange({ isConnected: true, isInternetReachable: true });
    await tick();
    expect(refreshFromCatalog).toHaveBeenCalledTimes(2);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0][1]).toContain('· 데미안');
});
