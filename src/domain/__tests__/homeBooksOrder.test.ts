import { newestFirst } from '../homeBooks';

describe('FR-04 S-10 #161 홈 읽는 중인 책 순서', () => {
    it('FR-04 S-10 최근에 등록한 책부터 보여 줘요', () => {
        const books = [{ id: 'old', createdAt: 100 }, { id: 'new', createdAt: 300 }, { id: 'mid', createdAt: 200 }];
        expect(newestFirst(books).map(book => book.id)).toEqual(['new', 'mid', 'old']);
    });

    it('FR-04 S-10 등록 시각이 같으면 원래 순서를 지켜요', () => {
        const books = [{ id: 'a', createdAt: 100 }, { id: 'b', createdAt: 100 }, { id: 'c', createdAt: 200 }];
        expect(newestFirst(books).map(book => book.id)).toEqual(['c', 'a', 'b']);
    });

    it('FR-04 S-10 원래 목록은 바꾸지 않아요', () => {
        const books = [{ id: 'a', createdAt: 1 }, { id: 'b', createdAt: 2 }];
        newestFirst(books);
        expect(books.map(book => book.id)).toEqual(['a', 'b']);
    });
});
