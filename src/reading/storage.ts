import Storage from 'expo-sqlite/kv-store';
import { deserializeTimer, serializeTimer, type TimerState } from '../domain/timerState';

export interface ReadingDraft { timer: TimerState; confirmedChecks: number }

/** #150: 진행 중 타이머를 저장·삭제하면 미니 바·홈 카드가 다시 읽도록 알린다. */
const listeners = new Set<() => void>();
export function subscribeReadingStorage(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
const notify = () => { listeners.forEach(listener => listener()); };

function parseDraft(raw: string): ReadingDraft {
    const draft: unknown = JSON.parse(raw);
    if (!draft || typeof draft !== 'object' || !('timer' in draft) || typeof draft.timer !== 'string' ||
        !('confirmedChecks' in draft) || typeof draft.confirmedChecks !== 'number' ||
        !Number.isSafeInteger(draft.confirmedChecks) || draft.confirmedChecks < 0) throw new Error('타이머 상태를 확인해 주세요.');
    const timer = deserializeTimer(draft.timer);
    if (!timer) throw new Error('타이머 상태를 확인해 주세요.');
    return { timer, confirmedChecks: draft.confirmedChecks };
}

/** 진행 중 상태만 KV에 보관한다. 개인 기록은 공통 RecordRepository에 저장한다. */
export function readingStorage(userId: string) {
    const key = `reading-timer:${userId}`;
    return {
        load(onInvalid?: () => void): ReadingDraft | null {
            const raw = Storage.getItemSync(key);
            if (raw === null) return null;
            try {
                return parseDraft(raw);
            } catch {
                Storage.removeItemSync(key);
                onInvalid?.();
                notify();
                return null;
            }
        },
        /** #150: 손상된 상태를 지우지 않고 읽기만 한다. 복원·초기화 안내는 타이머 화면이 맡는다. */
        peek(): ReadingDraft | null {
            const raw = Storage.getItemSync(key);
            if (raw === null) return null;
            try { return parseDraft(raw); } catch { return null; }
        },
        save(draft: ReadingDraft) {
            Storage.setItemSync(key, JSON.stringify({ timer: serializeTimer(draft.timer), confirmedChecks: draft.confirmedChecks }));
            notify();
        },
        clear() { Storage.removeItemSync(key); notify(); },
    };
}
