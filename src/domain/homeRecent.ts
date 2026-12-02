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

/** #166 S-10: 책마다 마지막으로 읽은 기록(삭제한 기록 제외). 끝난 시각 → 시작 시각 → 기록 ID가 늦은 쪽이 마지막이다. */
function lastSessions(sessions: readonly ReadingSession[]) {
    const last = new Map<string, ReadingSession>();
    for (const session of sessions) {
        if (session.deleted) continue;
        const kept = last.get(session.bookId);
        if (!kept || session.endedAt > kept.endedAt
            || (session.endedAt === kept.endedAt && (session.startedAt > kept.startedAt
                || (session.startedAt === kept.startedAt && session.id > kept.id)))) last.set(session.bookId, session);
    }
    return last;
}

/** #166 S-10: 읽는 중인 책 한 권과 마지막으로 읽은 날(KST, YYYY-MM-DD). 읽은 기록이 없으면 lastDate가 null이다. */
export interface HomeReadingBook<T> {
    readonly book: T;
    readonly lastDate: string | null;
}

/**
 * #166 S-10: 홈 "읽는 중인 책" 순서. 마지막으로 읽은 책부터(기록이 늦게 끝난 순) 보여 주고,
 * 한 번도 읽지 않은 책은 그 뒤에 최근에 등록한 책부터(createdAt 내림차순) 둔다. 그래도 같으면 원래 순서를 지킨다.
 * 첫 책이 "최근에 읽은 책"이라 홈에서 처음부터 골라져 있다.
 */
export function recentReadFirst<T extends { id: string; createdAt: number }>(
    books: readonly T[], sessions: readonly ReadingSession[],
): HomeReadingBook<T>[] {
    const last = lastSessions(sessions);
    return books.map((book, index) => ({ book, index, session: last.get(book.id) }))
        .sort((a, b) => {
            if (a.session && b.session) {
                return b.session.endedAt - a.session.endedAt || b.session.startedAt - a.session.startedAt
                    || (a.session.id < b.session.id ? 1 : a.session.id > b.session.id ? -1 : 0) || a.index - b.index;
            }
            if (a.session) return -1;
            if (b.session) return 1;
            return b.book.createdAt - a.book.createdAt || a.index - b.index;
        })
        .map(({ book, session }) => ({ book, lastDate: session ? kstDate(session.startedAt) : null }));
}

/**
 * #166 S-10: 가장 최근에 읽은 책 한 권(모든 책 중 기록이 가장 늦게 끝난 책). 삭제한 기록·삭제한 책은 빼고 본다.
 * 이 책이 읽는 중일 때만 홈에 '최근에 읽음'을 붙인다. 그 책을 다 읽으면(완독) 표시가 사라지고,
 * 다른 책을 새로 읽으면 그 책에 다시 붙는다. 기록이 없으면 null이다.
 */
export function latestReadBookId(sessions: readonly ReadingSession[], books: readonly { id: string; deleted: boolean }[]): string | null {
    const alive = new Set(books.filter(book => !book.deleted).map(book => book.id));
    let latest: ReadingSession | undefined;
    for (const session of lastSessions(sessions).values()) {
        if (!alive.has(session.bookId)) continue;
        if (!latest || session.endedAt > latest.endedAt
            || (session.endedAt === latest.endedAt && (session.startedAt > latest.startedAt
                || (session.startedAt === latest.startedAt && session.id > latest.id)))) latest = session;
    }
    return latest?.bookId ?? null;
}
