/** S-30 책장 검색: 비교할 글자. 띄어쓰기를 지우고 영문은 소문자로 바꾼다(한글 자모 조합도 하나로 맞춘다). */
export function shelfSearchKey(text: string) {
    return text.normalize('NFC').replace(/\s+/g, '').toLowerCase();
}

/** 낱말을 나누는 글자: 띄어쓰기와 제목에 흔한 문장 부호 */
const WORD_BREAK = /[\s:;,·.()[\]{}<>「」『』"'!?~\-–—/]+/;

/** 글 안의 낱말 하나가 검색어로 시작하면 맞는다. 여러 낱말에 걸쳐 써도(띄어쓰기 없이) 이어서 비교한다. */
function startsAtWord(text: string, key: string) {
    const words = text.split(WORD_BREAK).filter(word => word !== '');
    return words.some((_, i) => shelfSearchKey(words.slice(i).join('')).startsWith(key));
}

/** S-30 책장 검색: 제목이나 저자 어딘가에 검색어가 들어 있으면 맞는다. 검색어가 비어 있으면 모든 책이 맞는다. */
export function matchesShelfSearch(book: { title: string; author: string }, query: string) {
    const key = shelfSearchKey(query);
    if (key === '') return true;
    return shelfSearchKey(book.title).includes(key) || shelfSearchKey(book.author).includes(key);
}

/** S-30 책장 검색: 제목이나 저자의 낱말 하나가 검색어로 시작하면 맞는다("한" → "한국사 …"는 맞고 "투명한 나선"은 아니다). */
export function startsShelfSearch(book: { title: string; author: string }, query: string) {
    const key = shelfSearchKey(query);
    if (key === '') return true;
    return startsAtWord(book.title, key) || startsAtWord(book.author, key);
}

/**
 * S-30 책장 검색: 낱말 첫머리가 검색어와 맞는 책만 보여 준다. 그런 책이 한 권도 없을 때만
 * 낱말 중간에 들어 있는 책까지 넓혀 찾는다(예: "모스" → "코스모스"). 순서는 책장 순서 그대로다.
 */
export function searchShelfBooks<T extends { title: string; author: string }>(books: readonly T[], query: string): T[] {
    const starts = books.filter(book => startsShelfSearch(book, query));
    return starts.length > 0 ? starts : books.filter(book => matchesShelfSearch(book, query));
}
