import { matchesShelfSearch, searchShelfBooks, shelfSearchKey, startsShelfSearch } from '../shelfSearch';

const demian = { id: 'demian', title: '데미안', author: '헤르만 헤세' };
const store = { id: 'store', title: '불편한 편의점', author: '김호연' };
const habits = { id: 'habits', title: 'Atomic Habits', author: 'James Clear' };
const spiral = { id: 'spiral', title: '투명한 나선', author: '히가시노 게이고' };
const history = { id: 'history', title: '한국사 이상현상 연구원', author: '최인서' };
const cosmos = { id: 'cosmos', title: '청소년을 위한 코스모스', author: '에마뉘엘 보두엥' };
const science = { id: 'science', title: '이상한 과학책: 세상의 원리 편', author: '김진우' };

test('FR-04 S-30 책장 검색은 낱말 첫머리가 맞는 책만 보여 주고 낱말 중간에 든 글자는 빼요', () => {
    expect(searchShelfBooks([spiral, history, cosmos, science], '한')).toEqual([history]);
    expect(searchShelfBooks([spiral, history, cosmos, science], '코스')).toEqual([cosmos]);
    expect(searchShelfBooks([spiral, history, cosmos, science], '과학')).toEqual([science]);
});

test('FR-04 S-30 책장 검색은 제목 낱말과 저자로 찾아요', () => {
    expect(searchShelfBooks([demian, store, habits], '편의')).toEqual([store]);
    expect(searchShelfBooks([demian, store, habits], '헤세')).toEqual([demian]);
    expect(searchShelfBooks([demian, spiral], '게이고')).toEqual([spiral]);
});

test('FR-04 S-30 책장 검색은 띄어쓰기와 영문 대소문자를 무시하고 여러 낱말에 걸쳐 써도 찾아요', () => {
    expect(startsShelfSearch(store, '불편한편의점')).toBe(true);
    expect(startsShelfSearch(history, '이상현상연구')).toBe(true);
    expect(startsShelfSearch(demian, '헤르 만')).toBe(true);
    expect(startsShelfSearch(habits, 'atomic')).toBe(true);
    expect(startsShelfSearch(habits, 'JAMES  CLEAR')).toBe(true);
});

test('FR-04 S-30 첫머리가 맞는 책이 없으면 낱말 중간에 든 책까지 찾아요', () => {
    expect(searchShelfBooks([demian, cosmos], '모스')).toEqual([cosmos]);
    expect(matchesShelfSearch(spiral, '명한')).toBe(true);
});

test('FR-04 S-30 검색어가 비어 있거나 공백뿐이면 모든 책을 순서대로 보여 줘요', () => {
    expect(searchShelfBooks([store, demian], '')).toEqual([store, demian]);
    expect(searchShelfBooks([store, demian], '   ')).toEqual([store, demian]);
});

test('FR-04 S-30 맞는 책이 없으면 빈 목록이에요', () => {
    expect(searchShelfBooks([demian, store], '코스모스')).toEqual([]);
});

test('FR-04 S-30 한글 자모가 나뉘어 들어와도 같은 글자로 비교해요', () => {
    expect(shelfSearchKey('데미안')).toBe('데미안');
});
