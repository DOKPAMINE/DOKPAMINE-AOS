import { DAY_MS, kstDate } from './kstDate';

/**
 * #113 S-70 S-76: 독후감을 쓴 날(서버의 bodyWrittenAt)을 기기 시간대와 관계없이 KST 날짜로 보여 준다.
 * 화면 문구는 "2026. 11. 25.", 스크린리더는 "2026년 11월 25일"로 읽는다. 시각이 없거나 읽을 수 없으면 null이다.
 */
export function writtenDate(iso: string | null | undefined): { text: string; label: string } | null {
    if (!iso) return null;
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return null;
    const [year, month, day] = kstDate(ms).split('-').map(Number);
    return { text: `${year}. ${month}. ${day}.`, label: `${year}년 ${month}월 ${day}일` };
}

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

/**
 * #148 FR-08 S-70: 독후감을 쓴 시각(bodyWrittenAt)을 지금(nowMs)과 비교한 상대 시간. 날짜 경계는 KST다.
 * 1분 미만(기기 시계가 늦어 미래인 시각 포함) "방금", 1시간 미만 "N분 전", 24시간 미만 "N시간 전",
 * 그보다 오래됐고 KST로 어제면 "어제", 그 전은 올해면 "M. D.", 작년 이전이면 "YYYY. M. D."다.
 * label은 스크린리더 문구("방금", "3분 전", "어제", "11월 25일", "2025년 11월 25일")다. 시각이 없거나 읽을 수 없으면 null이다.
 */
export function relativeWrittenTime(iso: string | null | undefined, nowMs: number): { text: string; label: string } | null {
    if (!iso) return null;
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return null;
    const same = (text: string) => ({ text, label: text });
    const elapsed = nowMs - ms;
    if (elapsed < MINUTE_MS) return same('방금');
    if (elapsed < HOUR_MS) return same(`${Math.floor(elapsed / MINUTE_MS)}분 전`);
    if (elapsed < DAY_MS) return same(`${Math.floor(elapsed / HOUR_MS)}시간 전`);
    const day = kstDate(ms);
    // KST는 서머타임이 없어 하루 전 시각의 KST 날짜가 어제다.
    if (day === kstDate(nowMs - DAY_MS)) return same('어제');
    const [year, month, date] = day.split('-').map(Number);
    if (day.slice(0, 4) === kstDate(nowMs).slice(0, 4)) return { text: `${month}. ${date}.`, label: `${month}월 ${date}일` };
    return { text: `${year}. ${month}. ${date}.`, label: `${year}년 ${month}월 ${date}일` };
}

/** #148 S-70·S-71: 쓴 때를 스크린리더가 읽는 문구. "방금 쓴 독후감", "어제 쓴 독후감", "3분 전에 쓴 독후감", "11월 25일에 쓴 독후감". */
export function writtenPhrase(label: string): string {
    return label === '방금' || label === '어제' ? `${label} 쓴 독후감` : `${label}에 쓴 독후감`;
}

const filled = (text: string | null | undefined) => typeof text === 'string' && text.trim().length > 0;

/**
 * #113 S-76: 한 사람이 한 책에 쓴 공개 감상을 한줄평과 독후감으로 나눈다. 각 묶음 안은 서버 순서를 그대로 둔다.
 * 좋아요는 감상마다 하나라, 한줄평과 독후감이 함께 든 예전 감상은 독후감에만 한 번 넣고 카드에 한줄평을 함께 보여 준다.
 * 둘 다 비어 있는 감상은 보여 줄 내용이 없어 뺀다.
 */
export function splitUserBookReviews<T extends { oneLine?: string | null; body?: string | null }>(
    reviews: readonly T[],
): { oneLines: T[]; reports: T[] } {
    return {
        oneLines: reviews.filter(review => !filled(review.body) && filled(review.oneLine)),
        reports: reviews.filter(review => filled(review.body)),
    };
}

const timeOf = (iso: string | null | undefined): number | null => {
    if (!iso) return null;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? ms : null;
};

type BoxReview = {
    id: string; userBookId?: string | null; oneLine?: string | null; body?: string | null;
    publishedAt?: string | null; bodyWrittenAt?: string | null; likeCount: number;
};

/** #113 S-71: 사람의 책 하나(또는 userBookId가 없는 예전 응답의 감상 하나)를 박스 하나로 본다. */
export interface ReviewBox<T extends BoxReview> {
    key: string;
    userBookId: string | null;
    reviews: T[];
    representative: T;
}

/**
 * #113 S-71: 박스의 대표 감상은 가장 최근에 새로 쓴 독후감(bodyWrittenAt이 가장 늦은 것, 같으면 서버 순서가 앞선 것)이고,
 * 독후감이 없으면 서버 순서에서 첫 한줄평이다.
 */
export function boxRepresentative<T extends BoxReview>(reviews: readonly T[]): T {
    let best: T | undefined;
    let bestTime = -Infinity;
    for (const review of reviews) {
        if (!filled(review.body)) continue;
        const time = timeOf(review.bodyWrittenAt) ?? -Infinity;
        if (best === undefined || time > bestTime) { best = review; bestTime = time; }
    }
    return best ?? reviews.find(review => filled(review.oneLine)) ?? reviews[0];
}

/**
 * #113 S-71: 책 묶음의 감상을 사람의 책(userBookId)별 박스로 묶는다. 박스는 처음 나온 순서를 따른다.
 * userBookId를 주지 않는 예전 응답의 감상은 하나씩 박스가 된다.
 */
export function groupReviewBoxes<T extends BoxReview>(reviews: readonly T[]): ReviewBox<T>[] {
    const boxes = new Map<string, { userBookId: string | null; reviews: T[] }>();
    for (const review of reviews) {
        const key = review.userBookId ? `user-book:${review.userBookId}` : `review:${review.id}`;
        const box = boxes.get(key);
        if (box) box.reviews.push(review);
        else boxes.set(key, { userBookId: review.userBookId || null, reviews: [review] });
    }
    return [...boxes].map(([key, box]) => ({ key, ...box, representative: boxRepresentative(box.reviews) }));
}

export type ReviewBoxOrder = 'latest' | 'likes';

const latestPublished = (box: ReviewBox<BoxReview>) =>
    box.reviews.reduce<number | null>((latest, review) => {
        const time = timeOf(review.publishedAt);
        return time === null ? latest : latest === null ? time : Math.max(latest, time);
    }, null);
/**
 * #124 S-71 좋아요 많은 순 · #148 FR-09 S-71 사람 줄 하트 숫자: 그 사람이 이 책에 쓴 공개 감상(한줄평+독후감) 좋아요의 합계.
 * 서버가 감상마다 주는 likeCount를 더한다. 0보다 작거나 숫자가 아닌 값은 0으로 본다.
 */
export function boxLikeTotal(box: { reviews: readonly { likeCount: number }[] }): number {
    return box.reviews.reduce((sum, review) => sum + (Number.isFinite(review.likeCount) && review.likeCount > 0 ? review.likeCount : 0), 0);
}
const likeSum = boxLikeTotal;
// 서버의 UUID 문자열 오름차순과 같게, 로캘이 아닌 코드 단위로 비교한다.
const byCode = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

function compareLatest(a: ReviewBox<BoxReview>, b: ReviewBox<BoxReview>): number {
    const [timeA, timeB] = [latestPublished(a), latestPublished(b)];
    if (timeA !== timeB) {
        if (timeA === null) return 1;
        if (timeB === null) return -1;
        return timeB - timeA;
    }
    return byCode(a.userBookId ?? a.key, b.userBookId ?? b.key);
}

/**
 * #113 S-71: [최신순]은 박스 안 공개 감상 중 가장 늦은 publishedAt 내림차순(시각이 없으면 마지막, 같으면 userBookId 오름차순),
 * [좋아요 많은 순]은 박스 안 감상의 좋아요 합계 내림차순이고 같으면 최신순이다. 원본은 바꾸지 않는다.
 */
export function sortReviewBoxes<B extends ReviewBox<BoxReview>>(boxes: readonly B[], order: ReviewBoxOrder): B[] {
    return [...boxes].sort((a, b) => (order === 'likes' ? likeSum(b) - likeSum(a) : 0) || compareLatest(a, b));
}

/**
 * #113 S-76 · #148 S-72: 독후감 카드·상세 제목의 "독후감 N" 번호. 그 사람이 그 책에 쓴 공개 독후감을 bodyWrittenAt이 이른 순
 * (같으면 감상 ID 순)으로 1번부터 매긴다. 카드 순서는 바꾸지 않으므로 감상 ID별 번호를 돌려준다.
 * 서버가 주는 공개 독후감만으로 매기므로 비공개 독후감은 세지 않는다.
 * 쓴 시각이 없거나 읽을 수 없는 독후감이 하나라도 있으면(구버전 서버 등) 쓴 순서를 알 수 없어 빈 Map이고, 화면은 번호 없이 날짜만 보여 준다.
 */
export function userBookReportNumbers(reports: readonly Pick<BoxReview, 'id' | 'bodyWrittenAt'>[]): Map<string, number> {
    const timed = reports.map(report => ({ id: report.id, time: timeOf(report.bodyWrittenAt) }));
    if (timed.some(report => report.time === null)) return new Map();
    const ordered = timed.sort((a, b) => (a.time! - b.time!) || byCode(a.id, b.id));
    return new Map(ordered.map((report, index) => [report.id, index + 1]));
}

/** #148 S-72·S-76: 독후감 카드 제목. 번호가 있으면 "독후감 N", 없으면 "독후감"이다. */
export function reportTitle(number: number | undefined): string {
    return number === undefined ? '독후감' : `독후감 ${number}`;
}

/** #113 S-70·S-71: 스크린리더가 읽는 감상 앞부분. 공백을 한 칸으로 줄이고 max자를 넘으면 줄임표를 붙인다. */
export function previewText(text: string, max = 80): string {
    const compact = text.replace(/\s+/g, ' ').trim();
    const chars = Array.from(compact);
    return chars.length > max ? `${chars.slice(0, max).join('').trimEnd()}…` : compact;
}

/**
 * #113 S-70·S-71: 박스의 스크린리더 문구. 화면 순서와 같게 읽는다.
 * S-70(#156 카드): 닉네임 → (내 감상 칩) → 쓴 때(#148 닉네임 줄 끝의 상대 시간) → 감상 앞부분 → 아래 책 띠의 『제목』.
 *   예: "독자, 내 감상, 3분 전에 쓴 독후감, 각자의 길을 찾는 이야기, 『데미안』"
 * S-71: 책 제목은 묶음 제목에서 보여 주므로 bookTitle 없이 닉네임 → (내 감상 칩) → 쓴 때 → 감상 앞부분 → (#148 오른쪽 하트) 좋아요 합계.
 *   예: "독자, 내 감상, 어제 쓴 독후감, 각자의 길을 찾는 이야기, 좋아요 3개"
 */
export function loungeBoxLabel({ nickname, bookTitle, mine, text, date, likes }: {
    nickname: string; bookTitle?: string; mine: boolean; text: string; date: { label: string } | null; likes?: number;
}): string {
    const written = date ? writtenPhrase(date.label) : '';
    const who = [nickname, mine ? '내 감상' : ''];
    return [
        ...who,
        written,
        previewText(text),
        bookTitle === undefined ? '' : bookTitleLabel(bookTitle),
        likes === undefined ? '' : likeTotalLabel(likes),
    ].filter(Boolean).join(', ');
}

/** #148 FR-09 S-71 사람 줄 하트 숫자를 스크린리더가 읽는 문구. 예: "좋아요 3개" */
export function likeTotalLabel(count: number): string {
    return `좋아요 ${count}개`;
}

/**
 * #113 S-71: 책 묶음 제목 옆 표지. 묶음 감상 중 coverUrl이 있는 첫 감상의 표지이고, 없으면 null(기본 표지)이다.
 * 기본 표지에 쓰는 장르는 그 감상의 장르, 표지가 없으면 첫 감상의 장르다.
 */
export function groupCover(reviews: readonly { coverUrl?: string | null; genre: string }[]): { uri: string | null; genre: string } {
    const covered = reviews.find(review => typeof review.coverUrl === 'string' && review.coverUrl.trim().length > 0);
    return { uri: covered?.coverUrl ?? null, genre: (covered ?? reviews[0])?.genre ?? '기타' };
}

/**
 * #113 S-70·S-76: Noto Sans KR(Regular·Medium·Bold)의 『는 글자 칸(1em) 왼쪽 0.60em이 비어 있고, 한글은 약 0.03em이다.
 * 『를 그 차이(0.57em)만큼 왼쪽으로 당겨 아래 줄과 글자 왼쪽 끝을 맞춘다. 큰 글씨 설정(fontScale)만큼 함께 커진다.
 * 이 값은 Noto Sans KR 글꼴의 수치이므로, 글꼴을 불러오지 못해 기본 글꼴로 그릴 때는 당기지 않는다(0).
 */
export const OPENING_BRACKET_INDENT_EM = 0.57;
export function openingBracketIndent(fontSize: number, fontScale: number, notoLoaded: boolean): number {
    if (!notoLoaded) return 0;
    return Math.round(OPENING_BRACKET_INDENT_EM * fontSize * fontScale * 10) / 10;
}

/** #113 S-70: 『제목』 줄을 스크린리더가 한 번에 읽는 문구. 예: "『데미안』" */
export function bookTitleLabel(bookTitle: string): string {
    return `『${bookTitle}』`;
}

/** #124 S-70·S-71: 자동완성 목록에 보이는 책은 최대 5권이다. */
export const maxBookSuggestions = 5;

type SuggestionGroup<R> = { bookKey: string; bookTitle: string; bookAuthor: string; reviews: readonly R[] };

/** #124 S-70·S-71: 자동완성 목록의 책 한 권. readerCount는 S-71의 "N명의 감상"과 같은 박스(사람의 책) 수다. */
export interface BookSuggestion {
    bookKey: string;
    bookTitle: string;
    bookAuthor: string;
    cover: { uri: string | null; genre: string };
    readerCount: number;
}

/**
 * #124 S-70·S-71: 책별 감상 검색 결과에서 자동완성 목록을 만든다. 서버가 준 묶음 순서 그대로 앞에서 max권까지 둔다.
 * 표지는 S-71 묶음 머리와 같은 규칙(groupCover)이다.
 */
export function bookSuggestions<R extends BoxReview & { coverUrl?: string | null; genre: string }>(
    groups: readonly SuggestionGroup<R>[], max: number = maxBookSuggestions,
): BookSuggestion[] {
    return groups.slice(0, Math.max(0, max)).map(group => ({
        bookKey: group.bookKey,
        bookTitle: group.bookTitle,
        bookAuthor: group.bookAuthor,
        cover: groupCover(group.reviews),
        readerCount: groupReviewBoxes(group.reviews).length,
    }));
}

/** #124 S-70·S-71: 스크린리더가 읽는 자동완성 항목. 화면 순서와 같게 제목, 저자, N명의 감상으로 읽고 비어 있는 저자는 건너뛴다. */
export function bookSuggestionLabel(item: Pick<BookSuggestion, 'bookTitle' | 'bookAuthor' | 'readerCount'>): string {
    return [item.bookTitle.trim(), item.bookAuthor.trim(), `${item.readerCount}명의 감상`].filter(Boolean).join(', ');
}

/** #124 S-71: 자동완성에서 고른 책(bookKey)의 묶음을 검색 결과에서 찾는다. 없거나 bookKey가 비어 있으면 undefined다. */
export function findBookGroup<G extends { bookKey: string }>(groups: readonly G[], bookKey: string | null | undefined): G | undefined {
    return bookKey ? groups.find(group => group.bookKey === bookKey) : undefined;
}
