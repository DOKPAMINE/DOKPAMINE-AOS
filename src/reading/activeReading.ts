import { router, useIsFocused, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState } from 'react-native';
import { tokenStorage } from '../api/tokenStorage';
import { initializeDatabase } from '../db/client';
import type { BookRecord } from '../db/schema';
import { activeTimerStatus } from '../domain/activeTimer';
import { applyTimerChange, readingCheckDue, stopAtReadingCheck, timerTimeLabel } from '../domain/timerFlow';
import { elapsedMs, pauseTimer, resumeTimer, type TimerState } from '../domain/timerState';
import { readingStorage, subscribeReadingStorage, type ReadingDraft } from './storage';

const STORAGE_ERROR = '저장하지 못했어요. 기기 저장 공간을 확인하고 다시 시도해 주세요.';

export interface ActiveReading { userId: string; draft: ReadingDraft; book: BookRecord }

/**
 * #150 S-41·S-42: 기기 KV에 저장된 진행 중 타이머와 그 책. 타이머가 없거나, 책이 사라졌거나, 이미 저장한 세션이면 null이다.
 * 손상·삭제된 상태의 정리와 안내는 타이머 화면(useReadingTimer)이 맡으므로 여기서는 읽기만 한다.
 */
export async function loadActiveReading(): Promise<ActiveReading | null> {
    try {
        const account = await tokenStorage.getSession();
        if (!account) return null;
        const draft = readingStorage(account.userId).peek();
        if (!draft) return null;
        const { repository } = await initializeDatabase(account.userId);
        const book = repository.books.get(draft.timer.bookId);
        if (!book || repository.sessions.get(draft.timer.sessionId, true)) return null;
        return { userId: account.userId, draft, book };
    } catch {
        return null;
    }
}

const readingPath = (bookId: string) => `/reading-start?bookId=${bookId}` as Href;

/**
 * #150 FR-02 / S-40: 모든 "독서 시작" 진입점이 부르는 함수. 진행 중 타이머가 다른 책이면 한 번에 한 권만 잴 수 있다고 알리고,
 * 같은 책이거나 진행 중 타이머가 없으면 바로 타이머 화면으로 간다.
 * replace: 지금 화면을 타이머 화면으로 바꾼다(책 등록 직후). onCancel: Alert에서 "취소"를 눌렀을 때 할 일.
 */
export async function openReadingStart(bookId: string, options: { replace?: boolean; onCancel?: () => void } = {}): Promise<void> {
    const go = (href: Href) => { if (options.replace) router.replace(href); else router.push(href); };
    const active = await loadActiveReading();
    if (!active || active.draft.timer.bookId === bookId) { go(readingPath(bookId)); return; }
    Alert.alert(`『${active.book.title}』을 읽고 있어요`, '한 번에 한 권만 잴 수 있어요. 지금 책을 마친 뒤 새 책을 시작해 주세요.', [
        { text: '취소', style: 'cancel', onPress: options.onCancel },
        { text: '읽던 책으로 가기', onPress: () => go(readingPath(active.book.id)) },
    ], { cancelable: true, onDismiss: options.onCancel });
}

/**
 * #150 미니 타이머 바·홈 카드가 쓰는 진행 중 타이머. tick이 true이고 읽는 중이며 앱이 앞에 있을 때만 1초마다 다시 그린다.
 * 화면은 시간을 누적하지 않고, 그릴 때마다 저장된 시작 시각에서 타이머 화면과 같은 함수로 경과 시간을 계산한다.
 */
export function useActiveReading(tick: boolean) {
    const [reading, setReading] = useState<ActiveReading | null>(null);
    const [now, setNow] = useState(Date.now);
    const [foreground, setForeground] = useState(AppState.currentState !== 'background');

    useEffect(() => {
        let active = true;
        let version = 0;
        let unsubscribeRecords: (() => void) | undefined;
        const reload = () => {
            const current = ++version;
            void loadActiveReading().then(next => {
                if (!active || current !== version) return;
                setReading(next);
                setNow(Date.now());
            });
        };
        reload();
        const unsubscribeStorage = subscribeReadingStorage(reload);
        // 세션을 저장하거나 책을 지우면 기록 저장소가 바뀐다.
        void tokenStorage.getSession().then(account => account && initializeDatabase(account.userId)).then(prepared => {
            if (!active || !prepared) return;
            unsubscribeRecords = prepared.repository.subscribe(reload);
        }).catch(() => {});
        const subscription = AppState.addEventListener('change', state => {
            const isActive = state === 'active';
            setForeground(state !== 'background');
            // 백그라운드에서 돌아오면 저장된 시작 시각 기준으로 다시 계산한다.
            if (isActive) reload();
        });
        return () => { active = false; unsubscribeStorage(); unsubscribeRecords?.(); subscription.remove(); };
    }, []);

    const running = reading?.draft.timer.runningSinceMs != null;
    useEffect(() => {
        if (!tick || !running || !foreground) return;
        const update = () => setNow(Date.now());
        // 다시 보이기 시작하면 1초를 기다리지 않고 바로 맞춘다.
        const first = setTimeout(update, 0);
        const interval = setInterval(update, 1000);
        return () => { clearTimeout(first); clearInterval(interval); };
    }, [tick, running, foreground]);

    const change = useCallback((transition: (timer: TimerState, now: number) => TimerState) => {
        if (!reading) return;
        try {
            const store = readingStorage(reading.userId);
            const latest = store.peek() ?? reading.draft;
            const timestamp = Date.now();
            store.save({ ...latest, timer: applyTimerChange(latest.timer, latest.confirmedChecks, transition, timestamp) });
        } catch {
            Alert.alert('저장하지 못했어요', STORAGE_ERROR);
        }
    }, [reading]);

    if (!reading) return null;
    const { draft, book } = reading;
    // 화면에 그릴 때도 90분 확인 경계를 넘겨 세지 않는다(타이머 화면의 매초 갱신과 같은 계산).
    const timer = stopAtReadingCheck(draft.timer, draft.confirmedChecks, now);
    const open = () => router.push(readingPath(book.id));
    return {
        book,
        status: activeTimerStatus(timer),
        time: timerTimeLabel(elapsedMs(timer, now)),
        open,
        pause: () => change(pauseTimer),
        // 90분 확인이 필요하면 바로 다시 읽지 않고 타이머 화면에서 확인을 받는다.
        resume: () => { if (readingCheckDue(draft.timer, draft.confirmedChecks, Date.now())) open(); else change(resumeTimer); },
    };
}

export type ActiveReadingView = NonNullable<ReturnType<typeof useActiveReading>>;

/** 홈처럼 탭 화면 안에서 쓸 때는 그 탭이 보일 때만 1초마다 갱신한다. */
export function useFocusedActiveReading() {
    return useActiveReading(useIsFocused());
}
