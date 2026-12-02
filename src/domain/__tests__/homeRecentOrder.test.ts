import { latestReadBookId, recentReadFirst } from '../homeRecent';
import type { ReadingSession } from '../readingTypes';

const book = (id: string, createdAt = 0) => ({ id, createdAt });
function session(id: string, bookId: string, startedAt: string, minutes: number, extra: Partial<ReadingSession> = {}): ReadingSession {
    const start = Date.parse(startedAt);
    return { id, bookId, startedAt: start, endedAt: start + minutes * 60_000, activeSeconds: minutes * 60,
        startPage: 0, endPage: null, source: 'TIMER', deleted: false, createdAt: start, syncPending: false, localVersion: 1, ...extra };
}
const order = (items: { book: { id: string } }[]) => items.map(item => item.book.id);

describe('FR-04 S-10 #166 홈 읽는 중인 책 순서', () => {
    it('FR-04 S-10 마지막으로 읽은 책부터 보여 주고 마지막으로 읽은 날을 알려 줘요', () => {
        const result = recentReadFirst([book('a'), book('b'), book('c')], [
            session('s1', 'a', '2026-11-30T20:00:00+09:00', 30),
            session('s2', 'b', '2026-12-01T08:00:00+09:00', 20),
            session('s3', 'c', '2026-11-29T09:00:00+09:00', 60),
            session('s4', 'a', '2026-11-28T09:00:00+09:00', 60),
        ]);
        expect(order(result)).toEqual(['b', 'a', 'c']);
        expect(result.map(item => item.lastDate)).toEqual(['2026-12-01', '2026-11-30', '2026-11-29']);
    });

    it('FR-04 S-10 한 번도 읽지 않은 책은 읽은 책 뒤에 최근에 등록한 책부터 둬요', () => {
        const result = recentReadFirst([book('old', 100), book('read', 50), book('new', 300), book('mid', 200)], [
            session('s1', 'read', '2026-11-01T09:00:00+09:00', 10),
        ]);
        expect(order(result)).toEqual(['read', 'new', 'mid', 'old']);
        expect(result.map(item => item.lastDate)).toEqual(['2026-11-01', null, null, null]);
    });

    it('FR-04 S-10 삭제한 기록은 순서에 쓰지 않아요', () => {
        const result = recentReadFirst([book('a', 200), book('b', 100)], [
            session('gone', 'b', '2026-12-01T09:00:00+09:00', 10, { deleted: true }),
        ]);
        expect(order(result)).toEqual(['a', 'b']);
        expect(result[1].lastDate).toBeNull();
    });

    it('FR-04 S-10 끝난 시각이 같으면 나중에 시작한 기록, 그것도 같으면 원래 순서를 지켜요', () => {
        // 두 기록 모두 10:00에 끝난다.
        const result = recentReadFirst([book('a'), book('b'), book('c'), book('d')], [
            session('s1', 'a', '2026-12-01T09:00:00+09:00', 60),
            session('s2', 'b', '2026-12-01T09:30:00+09:00', 30),
        ]);
        expect(order(result)).toEqual(['b', 'a', 'c', 'd']);
    });

    it('FR-04 S-10 원래 목록은 바꾸지 않아요', () => {
        const books = [book('a', 1), book('b', 2)];
        recentReadFirst(books, []);
        expect(books.map(item => item.id)).toEqual(['a', 'b']);
    });
});

describe('FR-04 S-10 #166 홈 \'최근에 읽음\' 표시를 붙일 책', () => {
    const alive = (id: string) => ({ id, deleted: false });

    it('FR-04 S-10 모든 책 중 기록이 가장 늦게 끝난 책 한 권을 골라요', () => {
        expect(latestReadBookId([
            session('s1', 'a', '2026-11-30T20:00:00+09:00', 30),
            session('s2', 'b', '2026-12-01T08:00:00+09:00', 20),
        ], [alive('a'), alive('b')])).toBe('b');
    });

    it('FR-04 S-10 가장 최근에 읽은 책을 다 읽어도(완독) 그 책을 골라서, 홈은 표시를 붙이지 않아요', () => {
        // 'done'은 완독한 책이지만 마지막으로 읽은 책이다. 홈의 읽는 중 목록에는 없으니 표시가 사라진다.
        expect(latestReadBookId([
            session('s1', 'reading', '2026-11-30T20:00:00+09:00', 30),
            session('s2', 'done', '2026-12-01T08:00:00+09:00', 20),
        ], [alive('reading'), alive('done')])).toBe('done');
    });

    it('FR-04 S-10 삭제한 기록과 삭제한 책은 빼고 봐요', () => {
        expect(latestReadBookId([
            session('s1', 'a', '2026-11-30T20:00:00+09:00', 30),
            session('s2', 'b', '2026-12-01T08:00:00+09:00', 20, { deleted: true }),
            session('s3', 'gone', '2026-12-01T09:00:00+09:00', 20),
        ], [alive('a'), alive('b'), { id: 'gone', deleted: true }])).toBe('a');
    });

    it('FR-04 S-10 기록이 없으면 고르지 않아요', () => {
        expect(latestReadBookId([], [alive('a')])).toBeNull();
    });
});
