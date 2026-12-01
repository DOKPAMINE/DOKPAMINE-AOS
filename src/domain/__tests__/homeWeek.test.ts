import { homeWeekDays, WEEKDAY_LABELS } from '../homeWeek';
import type { ReadingSession } from '../readingTypes';

const book = { id: 'book', deleted: false };
function session(id: string, startedAt: string, activeSeconds: number, extra: Partial<ReadingSession> = {}): ReadingSession {
    const start = Date.parse(startedAt);
    return { id, bookId: book.id, startedAt: start, endedAt: start + activeSeconds * 1000, activeSeconds,
        startPage: 0, endPage: null, source: 'TIMER', deleted: false, createdAt: start, syncPending: false, localVersion: 1, ...extra };
}

describe('FR-05 S-10 홈 이번 주 7일 칸', () => {
    it('FR-05 S-10 월요일부터 일요일까지 7칸이고 오늘 칸을 표시해요', () => {
        // 2026-11-04는 수요일이다.
        const week = homeWeekDays([], [book], '2026-11-04');
        expect(week.map(day => day.label)).toEqual([...WEEKDAY_LABELS]);
        expect(week.map(day => day.date)).toEqual([
            '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08',
        ]);
        expect(week.map(day => day.today)).toEqual([false, false, true, false, false, false, false]);
        expect(week.map(day => day.future)).toEqual([false, false, false, true, true, true, true]);
    });

    it('FR-05 S-10 하루 합계 10분 이상인 날만 읽은 날이고 9분 59초는 아니에요', () => {
        const week = homeWeekDays([
            // 월요일(KST) 5분 + 5분 = 10분
            session('mon-1', '2026-11-02T01:00:00+09:00', 300),
            session('mon-2', '2026-11-02T22:00:00+09:00', 300),
            // 화요일(KST) 9분 59초
            session('tue', '2026-11-03T09:00:00+09:00', 599),
        ], [book], '2026-11-04');
        expect(week.map(day => day.read)).toEqual([true, false, false, false, false, false, false]);
    });

    it('FR-05 S-10 KST로 날을 나누고 자정을 넘긴 기록은 시작한 날에 세요', () => {
        // UTC로는 11월 2일 15:30이지만 KST로는 11월 3일 00:30에 시작했다.
        const week = homeWeekDays([session('night', '2026-11-02T15:30:00Z', 600)], [book], '2026-11-04');
        expect(week.find(day => day.read)?.date).toBe('2026-11-03');
    });

    it('FR-05 S-10 삭제한 기록, 삭제한 책의 기록, 오늘보다 뒤 날짜의 기록은 읽은 날로 보지 않아요', () => {
        const removed = { id: 'removed', deleted: true };
        const week = homeWeekDays([
            session('deleted', '2026-11-02T09:00:00+09:00', 3600, { deleted: true }),
            session('removed-book', '2026-11-03T09:00:00+09:00', 3600, { bookId: removed.id }),
            session('future', '2026-11-06T09:00:00+09:00', 3600),
        ], [book, removed], '2026-11-04');
        expect(week.every(day => !day.read)).toBe(true);
    });

    it('FR-05 S-10 일요일이면 그 주 월요일부터 오늘까지 보여 줘요', () => {
        const week = homeWeekDays([], [book], '2026-11-08');
        expect(week[0].date).toBe('2026-11-02');
        expect(week[6]).toMatchObject({ date: '2026-11-08', today: true, future: false });
    });

    it('FR-05 S-10 날짜 형식이 틀리면 알려 줘요', () => {
        expect(() => homeWeekDays([], [book], '2026/11/04')).toThrow(RangeError);
    });
});
