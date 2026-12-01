import { lastReadLabel, recentReading, type RecentCandidateBook } from '../homeRecent';
import type { ReadingSession } from '../readingTypes';

const book = (id: string, status: RecentCandidateBook['status'] = 'READING', deleted = false): RecentCandidateBook => ({ id, status, deleted });
function session(id: string, bookId: string, startedAt: string, minutes: number, extra: Partial<ReadingSession> = {}): ReadingSession {
    const start = Date.parse(startedAt);
    return { id, bookId, startedAt: start, endedAt: start + minutes * 60_000, activeSeconds: minutes * 60,
        startPage: 0, endPage: null, source: 'TIMER', deleted: false, createdAt: start, syncPending: false, localVersion: 1, ...extra };
}

describe('FR-02 S-10 홈 최근에 읽은 책', () => {
    it('FR-02 S-10 기록이 가장 늦게 끝난 읽는 중 책을 골라요', () => {
        expect(recentReading([
            session('s1', 'a', '2026-11-30T20:00:00+09:00', 30),
            session('s2', 'b', '2026-12-01T08:00:00+09:00', 20),
            session('s3', 'a', '2026-11-29T09:00:00+09:00', 60),
        ], [book('a'), book('b')])).toEqual({ bookId: 'b', lastDate: '2026-12-01' });
    });

    it('FR-02 S-10 완독·읽고 싶은 책·삭제한 책·삭제한 기록은 고르지 않아요', () => {
        expect(recentReading([
            session('done', 'done', '2026-12-01T09:00:00+09:00', 30),
            session('want', 'want', '2026-12-01T09:00:00+09:00', 30),
            session('removed', 'removed', '2026-12-01T09:00:00+09:00', 30),
            session('deleted', 'a', '2026-12-01T09:00:00+09:00', 30, { deleted: true }),
            session('kept', 'a', '2026-11-28T09:00:00+09:00', 10),
        ], [book('done', 'DONE'), book('want', 'WANT'), book('removed', 'READING', true), book('a')]))
            .toEqual({ bookId: 'a', lastDate: '2026-11-28' });
    });

    it('FR-02 S-10 타이머가 켜진 책은 빼고 그다음 책을 골라요', () => {
        const sessions = [session('s1', 'a', '2026-12-01T09:00:00+09:00', 30), session('s2', 'b', '2026-11-30T09:00:00+09:00', 30)];
        expect(recentReading(sessions, [book('a'), book('b')], 'a')).toEqual({ bookId: 'b', lastDate: '2026-11-30' });
    });

    it('FR-02 S-10 고를 기록이 없으면 없음(null)이에요', () => {
        expect(recentReading([], [book('a')])).toBeNull();
        expect(recentReading([session('s1', 'a', '2026-12-01T09:00:00+09:00', 30)], [book('a')], 'a')).toBeNull();
    });

    it('FR-02 S-10 끝난 시각이 같으면 나중에 시작한 기록, 그것도 같으면 ID가 큰 기록을 골라요', () => {
        const end = '2026-12-01T10:00:00+09:00';
        expect(recentReading([
            session('s1', 'a', '2026-12-01T09:00:00+09:00', 60),
            session('s2', 'b', '2026-12-01T09:30:00+09:00', 30),
        ], [book('a'), book('b')])?.bookId).toBe('b');
        expect(recentReading([
            session('s1', 'a', end, 0),
            session('s2', 'b', end, 0),
        ], [book('a'), book('b')])?.bookId).toBe('b');
    });

    it('FR-02 S-10 KST로 날을 나눠요', () => {
        // UTC 11월 30일 15:30 = KST 12월 1일 00:30
        expect(recentReading([session('s1', 'a', '2026-11-30T15:30:00Z', 10)], [book('a')])?.lastDate).toBe('2026-12-01');
    });
});

describe('FR-02 S-10 마지막으로 읽은 날 표시', () => {
    it('FR-02 S-10 오늘·어제·N일 전·M월 D일로 보여 줘요', () => {
        expect(lastReadLabel('2026-12-01', '2026-12-01')).toBe('오늘');
        expect(lastReadLabel('2026-11-30', '2026-12-01')).toBe('어제');
        expect(lastReadLabel('2026-11-25', '2026-12-01')).toBe('6일 전');
        expect(lastReadLabel('2026-11-24', '2026-12-01')).toBe('11월 24일');
    });

    it('FR-02 S-10 오늘보다 뒤 날짜는 오늘로 보고, 형식이 틀리면 알려 줘요', () => {
        expect(lastReadLabel('2026-12-03', '2026-12-01')).toBe('오늘');
        expect(() => lastReadLabel('2026/12/01', '2026-12-01')).toThrow(RangeError);
    });
});
