import { bookSuggestionLabel, boxLikeTotal, likeTotalLabel, bookSuggestions, bookTitleLabel, boxRepresentative, findBookGroup, maxBookSuggestions, groupCover, groupReviewBoxes, loungeBoxLabel, OPENING_BRACKET_INDENT_EM, openingBracketIndent, previewText, relativeWrittenTime, sortReviewBoxes, splitUserBookReviews, reportTitle, userBookReportNumbers, writtenDate, writtenPhrase } from '../loungeRules';

test('#113 #148 S-70 스크린리더는 『제목』 줄을 "『제목』"으로 한 번에 읽어요', () => {
    expect(bookTitleLabel('데미안')).toBe('『데미안』');
});

test.each([
    ['2026-11-24T15:00:00Z', '2026. 11. 25.', '2026년 11월 25일'],
    ['2026-11-24T14:59:59.999Z', '2026. 11. 24.', '2026년 11월 24일'],
    ['2026-01-04T23:30:00+09:00', '2026. 1. 4.', '2026년 1월 4일'],
    ['2026-12-31T15:00:00Z', '2027. 1. 1.', '2027년 1월 1일'],
])('#113 S-70 S-76 독후감을 쓴 시각 %s는 기기 시간대와 관계없이 KST로 %s예요', (iso, text, label) => {
    expect(writtenDate(iso)).toEqual({ text, label });
});

test.each([null, undefined, '', '날짜 아님'])('#113 S-70 독후감을 쓴 시각이 %p이면 날짜를 보여 주지 않아요', iso => {
    expect(writtenDate(iso)).toBeNull();
});

test('#113 S-76 한줄평과 독후감을 나누고 각 묶음은 서버 순서를 지켜요', () => {
    const reviews = [
        { id: 'report-new', oneLine: null, body: '두 번째 독후감' },
        { id: 'one-line', oneLine: '한줄평', body: null },
        { id: 'both', oneLine: '예전 한줄평', body: '예전 독후감' },
        { id: 'report-old', oneLine: '', body: '첫 독후감' },
        { id: 'empty', oneLine: '  ', body: ' ' },
        { id: 'one-line-old', oneLine: '예전 한줄평만', body: '   ' },
    ];
    const { oneLines, reports } = splitUserBookReviews(reviews);
    expect(oneLines.map(review => review.id)).toEqual(['one-line', 'one-line-old']);
    // 한줄평과 독후감이 함께 든 예전 감상은 좋아요가 하나라 독후감에만 한 번 넣는다.
    expect(reports.map(review => review.id)).toEqual(['report-new', 'both', 'report-old']);
});

const review = (id: string, fields: Partial<{ userBookId: string | null; oneLine: string | null; body: string | null;
    publishedAt: string | null; bodyWrittenAt: string | null; likeCount: number }> = {}) =>
    ({ id, userBookId: null, oneLine: null, body: null, publishedAt: null, bodyWrittenAt: null, likeCount: 0, ...fields });

test('#113 S-71 대표 감상은 가장 최근에 새로 쓴 독후감이고 같으면 서버 순서가 앞선 것, 독후감이 없으면 첫 한줄평이에요', () => {
    expect(boxRepresentative([
        review('a', { body: '독후감', bodyWrittenAt: '2026-11-01T00:00:00Z' }),
        review('b', { oneLine: '한줄평' }),
        review('c', { body: '새 독후감', bodyWrittenAt: '2026-11-10T00:00:00Z' }),
        review('d', { body: '같은 시각', bodyWrittenAt: '2026-11-10T00:00:00Z' }),
    ]).id).toBe('c');
    expect(boxRepresentative([review('a', { oneLine: ' ' }), review('b', { oneLine: '한줄평' }), review('c', { oneLine: '다음' })]).id).toBe('b');
    expect(boxRepresentative([review('a', { body: '시각 없는 독후감' }), review('b', { oneLine: '한줄평' })]).id).toBe('a');
});

test('#113 S-71 감상을 userBookId별 박스로 묶고 userBookId가 없는 감상은 하나씩 박스가 돼요', () => {
    const boxes = groupReviewBoxes([
        review('a', { userBookId: 'u1' }), review('b', { userBookId: 'u2' }), review('c'), review('d', { userBookId: 'u1' }),
    ]);
    expect(boxes.map(box => [box.key, box.userBookId, box.reviews.map(item => item.id)])).toEqual([
        ['user-book:u1', 'u1', ['a', 'd']], ['user-book:u2', 'u2', ['b']], ['review:c', null, ['c']],
    ]);
});

test('#113 S-71 최신순은 가장 늦은 공개 시각, 시각이 없으면 마지막, 같으면 userBookId 순이에요', () => {
    const boxes = groupReviewBoxes([
        review('a', { userBookId: 'u-b', publishedAt: '2026-11-01T00:00:00Z' }),
        review('b', { userBookId: 'u-none' }),
        review('c', { userBookId: 'u-c', publishedAt: '2026-10-01T00:00:00Z' }),
        review('d', { userBookId: 'u-c', publishedAt: '2026-11-05T00:00:00Z' }),
        review('e', { userBookId: 'u-a', publishedAt: '2026-11-01T00:00:00Z' }),
    ]);
    expect(sortReviewBoxes(boxes, 'latest').map(box => box.userBookId)).toEqual(['u-c', 'u-a', 'u-b', 'u-none']);
    // 원본 순서는 바꾸지 않는다.
    expect(boxes.map(box => box.userBookId)).toEqual(['u-b', 'u-none', 'u-c', 'u-a']);
});

test('#113 S-71 좋아요 많은 순은 박스 안 좋아요 합계이고 같으면 최신순이에요', () => {
    const boxes = groupReviewBoxes([
        review('a', { userBookId: 'u1', likeCount: 3, publishedAt: '2026-11-01T00:00:00Z' }),
        review('b', { userBookId: 'u1', likeCount: 2, publishedAt: '2026-10-01T00:00:00Z' }),
        review('c', { userBookId: 'u2', likeCount: 5, publishedAt: '2026-11-10T00:00:00Z' }),
        review('d', { userBookId: 'u3', likeCount: 9, publishedAt: '2026-09-01T00:00:00Z' }),
    ]);
    // u3 9개 > u1·u2 5개 동점은 최신순(u2 11월 10일 > u1 11월 1일)이다.
    expect(sortReviewBoxes(boxes, 'likes').map(box => box.userBookId)).toEqual(['u3', 'u2', 'u1']);
});

test('#113 #148 S-76 독후감 번호는 쓴 시각이 이른 순, 같으면 ID 순으로 매기고 카드 순서는 바꾸지 않아요', () => {
    const numbers = userBookReportNumbers([
        { id: 'new', bodyWrittenAt: '2026-11-15T03:00:00Z' },
        { id: 'b-same', bodyWrittenAt: '2026-11-14T15:00:00Z' },
        { id: 'a-same', bodyWrittenAt: '2026-11-14T15:00:00Z' },
    ]);
    expect(Object.fromEntries(numbers)).toEqual({ 'a-same': 1, 'b-same': 2, new: 3 });
    expect(userBookReportNumbers([])).toEqual(new Map());
});

test('#148 S-76 쓴 시각이 없거나 읽을 수 없는 독후감이 하나라도 있으면 쓴 순서를 알 수 없어 번호를 매기지 않아요', () => {
    expect(userBookReportNumbers([{ id: 'a', bodyWrittenAt: '2026-11-15T03:00:00Z' }, { id: 'none', bodyWrittenAt: null }])).toEqual(new Map());
    expect(userBookReportNumbers([{ id: 'a', bodyWrittenAt: '2026-11-15T03:00:00Z' }, { id: 'old' }])).toEqual(new Map());
    expect(userBookReportNumbers([{ id: 'bad', bodyWrittenAt: '어제' }])).toEqual(new Map());
});

test('#148 S-72 S-76 독후감 카드 제목은 번호가 있으면 "독후감 N", 없으면 "독후감"이에요', () => {
    expect(reportTitle(2)).toBe('독후감 2');
    expect(reportTitle(undefined)).toBe('독후감');
});

test('#113 S-70 S-71 스크린리더용 감상 앞부분은 공백을 한 칸으로 줄이고 80자를 넘으면 줄임표를 붙여요', () => {
    expect(previewText('  첫 줄\n\n둘째   줄 ')).toBe('첫 줄 둘째 줄');
    expect(previewText('가'.repeat(80))).toBe('가'.repeat(80));
    expect(previewText('가'.repeat(81))).toBe(`${'가'.repeat(80)}…`);
    // 자른 자리 끝의 공백은 지우고 줄임표를 붙인다.
    expect(previewText(`${'가'.repeat(79)} 나다`)).toBe(`${'가'.repeat(79)}…`);
    // 이모지처럼 두 코드 단위인 글자를 반으로 자르지 않는다.
    expect(previewText('📚'.repeat(81))).toBe(`${'📚'.repeat(80)}…`);
});

test('#113 #148 #156 S-70 카드는 닉네임 → 쓴 때 → 감상 → 『제목』 순서로 읽고, 내 박스면 닉네임 뒤에 "내 감상" 칩을 읽어요', () => {
    expect(loungeBoxLabel({ nickname: '독자', bookTitle: '데미안', mine: false, text: '오래 남았어요.', date: { label: '2026년 11월 25일' } }))
        .toBe('독자, 2026년 11월 25일에 쓴 독후감, 오래 남았어요., 『데미안』');
    expect(loungeBoxLabel({ nickname: '독자', bookTitle: '데미안', mine: true, text: '한줄평', date: null }))
        .toBe('독자, 내 감상, 한줄평, 『데미안』');
    expect(loungeBoxLabel({ nickname: '독자', bookTitle: '데미안', mine: false, text: ' ', date: null })).toBe('독자, 『데미안』');
});

test('#113 #148 S-71 박스는 책 제목 없이 닉네임 → 쓴 때 → 감상 순서로 읽고, 내 박스면 닉네임 뒤에 "내 감상" 칩을 읽어요', () => {
    expect(loungeBoxLabel({ nickname: '독자', mine: true, text: '오래 남았어요.', date: { label: '2026년 11월 25일' } }))
        .toBe('독자, 내 감상, 2026년 11월 25일에 쓴 독후감, 오래 남았어요.');
    expect(loungeBoxLabel({ nickname: '독자', mine: false, text: '한줄평', date: null })).toBe('독자, 한줄평');
});

test('#113 S-71 묶음 표지는 coverUrl이 있는 첫 감상의 것이고, 없으면 첫 감상 장르의 기본 표지예요', () => {
    expect(groupCover([
        { coverUrl: null, genre: '소설' }, { coverUrl: ' ', genre: '시' },
        { coverUrl: 'https://a.example/1.jpg', genre: '에세이' }, { coverUrl: 'https://a.example/2.jpg', genre: '과학' },
    ])).toEqual({ uri: 'https://a.example/1.jpg', genre: '에세이' });
    expect(groupCover([{ genre: '소설' }, { coverUrl: null, genre: '시' }])).toEqual({ uri: null, genre: '소설' });
    expect(groupCover([])).toEqual({ uri: null, genre: '기타' });
});

test.each([[16, 1, 9.1], [18, 1, 10.3], [16, 2, 18.2], [18, 1.3, 13.3]])(
    '#113 S-70 S-76 Noto Sans KR이면 『를 왼쪽 빈 공간 0.57em만큼 당겨요: %ssp, 글씨 배율 %s → %sdp', (fontSize, fontScale, indent) => {
        expect(OPENING_BRACKET_INDENT_EM).toBe(0.57);
        expect(openingBracketIndent(fontSize, fontScale, true)).toBe(indent);
    },
);

test('#113 S-70 S-76 Noto Sans KR을 불러오지 못했으면 『를 당기지 않아요', () => {
    expect(openingBracketIndent(16, 1, false)).toBe(0);
    expect(openingBracketIndent(18, 2, false)).toBe(0);
});

describe('#124 S-70 S-71 책 이름 자동완성 규칙', () => {
    const review = { id: 'r1', userBookId: 'ub-1' as string | null, likeCount: 0, genre: '소설', coverUrl: null as string | null };
    const group = (i: number, reviews: (typeof review)[] = [{ ...review, id: `r${i}`, userBookId: `ub-${i}` }]) =>
        ({ bookKey: `text:${i}`, bookTitle: `데미안 ${i}`, bookAuthor: '헤르만 헤세', reviews });

    test('서버의 책 묶음 순서 그대로 앞에서 최대 5권이에요', () => {
        expect(maxBookSuggestions).toBe(5);
        const items = bookSuggestions([1, 2, 3, 4, 5, 6].map(i => group(i)));
        expect(items.map(item => item.bookKey)).toEqual(['text:1', 'text:2', 'text:3', 'text:4', 'text:5']);
        expect(bookSuggestions([group(1)], 0)).toEqual([]);
    });

    test('"N명의 감상"은 S-71처럼 사람의 책 박스 수이고, 표지는 coverUrl이 있는 첫 감상의 것이에요', () => {
        const [item] = bookSuggestions([group(1, [
            { ...review, id: 'a', userBookId: 'ub-1' },
            { ...review, id: 'b', userBookId: 'ub-1', coverUrl: 'https://image.example.com/1.jpg' },
            { ...review, id: 'c', userBookId: 'ub-2', genre: '에세이' },
            { ...review, id: 'd', userBookId: null },
        ])]);
        expect(item).toEqual({ bookKey: 'text:1', bookTitle: '데미안 1', bookAuthor: '헤르만 헤세',
            cover: { uri: 'https://image.example.com/1.jpg', genre: '소설' }, readerCount: 3 });
    });

    test('스크린리더는 "제목, 저자, N명의 감상"으로 읽고 비어 있는 저자는 건너뛰어요', () => {
        expect(bookSuggestionLabel({ bookTitle: '데미안', bookAuthor: '헤르만 헤세', readerCount: 2 })).toBe('데미안, 헤르만 헤세, 2명의 감상');
        expect(bookSuggestionLabel({ bookTitle: '데미안', bookAuthor: '', readerCount: 1 })).toBe('데미안, 1명의 감상');
    });

    test('S-71은 검색 결과에서 고른 책(bookKey) 묶음 하나만 찾아요', () => {
        const groups = [group(1), group(2)];
        expect(findBookGroup(groups, 'text:2')).toBe(groups[1]);
        expect(findBookGroup(groups, 'text:none')).toBeUndefined();
        expect(findBookGroup(groups, '')).toBeUndefined();
        expect(findBookGroup(groups, undefined)).toBeUndefined();
    });
});

describe('#148 FR-08 S-70 최근 공개 감상의 상대 시간', () => {
    // 지금은 KST 2026년 11월 30일 오후 3시다.
    const now = Date.parse('2026-11-30T15:00:00+09:00');
    test.each([
        ['2026-11-30T15:00:00+09:00', '방금', '방금'],
        ['2026-11-30T14:59:00.001+09:00', '방금', '방금'],
        ['2026-11-30T15:05:00+09:00', '방금', '방금'],
        ['2026-11-30T14:59:00+09:00', '1분 전', '1분 전'],
        ['2026-11-30T14:00:00.001+09:00', '59분 전', '59분 전'],
        ['2026-11-30T14:00:00+09:00', '1시간 전', '1시간 전'],
        ['2026-11-30T00:00:00+09:00', '15시간 전', '15시간 전'],
        ['2026-11-29T15:00:00.001+09:00', '23시간 전', '23시간 전'],
        ['2026-11-29T15:00:00+09:00', '어제', '어제'],
        ['2026-11-29T00:00:00+09:00', '어제', '어제'],
        ['2026-11-28T23:59:59.999+09:00', '11. 28.', '11월 28일'],
        ['2026-01-01T00:00:00+09:00', '1. 1.', '1월 1일'],
        ['2025-12-31T23:59:59.999+09:00', '2025. 12. 31.', '2025년 12월 31일'],
    ])('쓴 시각이 %s이면 "%s"로 보이고 스크린리더는 "%s"로 읽어요', (iso, text, label) => {
        expect(relativeWrittenTime(iso, now)).toEqual({ text, label });
    });

    test('24시간이 안 지났으면 KST로 어제 쓴 감상도 "N시간 전"이고, 날짜 경계는 기기 시간대가 아닌 KST예요', () => {
        const morning = Date.parse('2026-11-30T08:00:00+09:00');
        expect(relativeWrittenTime('2026-11-29T23:00:00+09:00', morning)?.text).toBe('9시간 전');
        // UTC로는 11월 28일이지만 KST로는 11월 29일(어제)이다.
        expect(relativeWrittenTime('2026-11-28T15:30:00Z', morning)?.text).toBe('어제');
        // 새해 첫날 오전에는 어제가 작년 12월 31일이다.
        const newYear = Date.parse('2027-01-01T09:00:00+09:00');
        expect(relativeWrittenTime('2026-12-31T08:00:00+09:00', newYear)?.text).toBe('어제');
        expect(relativeWrittenTime('2026-12-30T08:00:00+09:00', newYear)?.text).toBe('2026. 12. 30.');
    });

    test.each([null, undefined, '', '날짜 아님'])('쓴 시각이 %p이면 시간을 보여 주지 않아요', iso => {
        expect(relativeWrittenTime(iso, now)).toBeNull();
    });

    test('스크린리더는 "방금 쓴", "어제 쓴", "3분 전에 쓴", "11월 25일에 쓴 독후감"으로 읽어요', () => {
        expect(['방금', '어제', '3분 전', '11월 25일'].map(writtenPhrase))
            .toEqual(['방금 쓴 독후감', '어제 쓴 독후감', '3분 전에 쓴 독후감', '11월 25일에 쓴 독후감']);
    });
});

test('#148 FR-09 S-71 사람 줄 하트 숫자는 그 사람이 이 책에 쓴 공개 감상(한줄평+독후감) 좋아요의 합계예요', () => {
    expect(boxLikeTotal({ reviews: [{ likeCount: 2 }, { likeCount: 0 }, { likeCount: 5 }] })).toBe(7);
    expect(boxLikeTotal({ reviews: [{ likeCount: 3 }] })).toBe(3);
    expect(boxLikeTotal({ reviews: [] })).toBe(0);
    // 잘못된 값(음수·숫자 아님)은 0으로 본다.
    expect(boxLikeTotal({ reviews: [{ likeCount: -1 }, { likeCount: Number.NaN }, { likeCount: 4 }] })).toBe(4);
    expect(likeTotalLabel(0)).toBe('좋아요 0개');
    expect(likeTotalLabel(7)).toBe('좋아요 7개');
});

test('#156 FR-09 S-71 책 정보 좋아요 합계는 화면의 모든 사람 줄 합계를 더한 값과 같아요', () => {
    const reviews = [
        { id: 'a', userBookId: 'ub-1', likeCount: 2 }, { id: 'b', userBookId: 'ub-1', likeCount: 4 },
        { id: 'c', userBookId: 'ub-2', likeCount: 9 }, { id: 'd', likeCount: 0 }, { id: 'e', userBookId: 'ub-3', likeCount: -1 },
    ];
    const rows = groupReviewBoxes(reviews).map(boxLikeTotal);
    expect(rows).toEqual([6, 9, 0, 0]);
    expect(boxLikeTotal({ reviews })).toBe(15);
    expect(boxLikeTotal({ reviews })).toBe(rows.reduce((sum, value) => sum + value, 0));
});

test('#148 FR-09 S-71 박스는 문구 끝에 좋아요 합계를 읽고, S-70 박스는 합계를 읽지 않아요', () => {
    expect(loungeBoxLabel({ nickname: '독자', mine: false, text: '한줄평', date: null, likes: 3 })).toBe('독자, 한줄평, 좋아요 3개');
    expect(loungeBoxLabel({ nickname: '독자', mine: false, text: '한줄평', date: null, likes: 0 })).toBe('독자, 한줄평, 좋아요 0개');
    expect(loungeBoxLabel({ nickname: '독자', bookTitle: '데미안', mine: false, text: '한줄평', date: null })).toBe('독자, 한줄평, 『데미안』');
});
