import { DAY_MS, kstDate, parseDate } from './kstDate';
import type { ReadingSession } from './readingTypes';

/** S-10: 최근에 읽은 책을 고를 때 필요한 책 정보 */
export interface RecentCandidateBook {
    readonly id: string;
    readonly deleted: boolean;
    readonly status: 'WANT' | 'READING' | 'DONE';
}

/** S-10: 홈 "최근에 읽은 책" */
export interface RecentReading {
    readonly bookId: string;
    /** 마지막 기록을 시작한 날(KST, YYYY-MM-DD) */
    readonly lastDate: string;
}

/**
 * #161 S-10: 기록이 가장 늦게 끝난 '읽는 중' 책. 누르면 바로 그 책으로 독서를 시작한다.
 * 삭제한 기록·삭제한 책, 읽는 중이 아닌 책(완독·읽고 싶은 책), excludeBookId(지금 타이머가 켜진 책)는 고르지 않는다.
 * 끝난 시각이 같으면 나중에 시작한 기록, 그것도 같으면 기록 ID가 큰 쪽을 골라 늘 같은 결과를 낸다.
 */
export function recentReading(
    sessions: readonly ReadingSession[], books: readonly RecentCandidateBook[], excludeBookId?: string | null,
): RecentReading | null {
    const reading = new Set(books.filter(book => !book.deleted && book.status === 'READING' && book.id !== excludeBookId).map(book => book.id));
    let latest: ReadingSession | null = null;
    for (const session of sessions) {
        if (session.deleted || !reading.has(session.bookId)) continue;
        if (!latest
            || session.endedAt > latest.endedAt
            || (session.endedAt === latest.endedAt && (session.startedAt > latest.startedAt
                || (session.startedAt === latest.startedAt && session.id > latest.id)))) latest = session;
    }
    return latest ? { bookId: latest.bookId, lastDate: kstDate(latest.startedAt) } : null;
}

/** #161 S-10: 마지막으로 읽은 날을 "오늘·어제·N일 전(6일까지)·M월 D일"로 보여 준다. 오늘보다 뒤 날짜(기기 시각 오류)는 오늘로 본다. */
export function lastReadLabel(lastDate: string, today: string): string {
    const last = parseDate(lastDate);
    const now = parseDate(today);
    if (last === null || now === null) throw new RangeError('날짜는 YYYY-MM-DD 형식의 유효한 날짜여야 해요.');
    const days = Math.round((now - last) / DAY_MS);
    if (days <= 0) return '오늘';
    if (days === 1) return '어제';
    if (days < 7) return `${days}일 전`;
    const [, month, day] = lastDate.split('-').map(Number);
    return `${month}월 ${day}일`;
}
