import { REPORT_PAGE_SIZE, bookOneLine, bookReports, bookVisibility, numberedBookReports, reportDate, reportHeading, reportPage, reportPreview, hasOneLineConflict, mixedVisibilityBooks, needsPublishConfirm, oneLineSchema, planOneLineSave, planReportSave, planReviewPartDelete, reportSchema, visibilityToKeepAfterDelete } from '../reviewRules';
import { KST_OFFSET_MS } from '../kstDate';

const entry = (id: string, oneLine: string | null, body: string | null, createdAt: number, updatedAt = createdAt) =>
    ({ id, oneLine, body, createdAt, updatedAt });

test('#75 S-31 S-50 책의 한줄평은 한줄평이 든 감상 중 가장 최근에 고친 하나예요', () => {
    expect(bookOneLine([entry('a', null, '독후감', 30)])).toBeUndefined();
    expect(bookOneLine([entry('a', '처음', null, 10, 10), entry('b', '  ', null, 40), entry('c', '고친 한줄평', null, 5, 20)])?.id).toBe('c');
});
test('#75 S-50 독후감은 내용이 있는 감상만 최신 작성 순으로 모아요', () => {
    const reports = bookReports([entry('a', '한줄평', null, 50), entry('b', null, '첫 독후감', 10), entry('c', null, '둘째 독후감', 20, 20)]);
    expect(reports.map(report => report.id)).toEqual(['c', 'b']);
});
test.each([[100, true], [101, false]])('#75 FR-07 S-51 한줄평 화면은 %i자 허용 여부가 %s예요', (count, success) => {
    expect(oneLineSchema.safeParse({ text: '가'.repeat(count) }).success).toBe(success);
});
test('#75 FR-08 S-51 한줄평은 공백만 입력하면 저장할 수 없고 공개 범위를 생략하면 비공개예요', () => {
    expect(oneLineSchema.safeParse({ text: '  ' }).success).toBe(false);
    expect(oneLineSchema.parse({ text: ' 한줄평 ' })).toEqual({ text: '한줄평', visibility: 'PRIVATE' });
    expect(oneLineSchema.safeParse({ text: '한줄평', visibility: 'UNKNOWN' }).success).toBe(false);
});
test('#75 S-51 처음 쓰는 한줄평은 입력한 공개 범위로 저장해요', () => {
    expect(planOneLineSave({ text: ' 첫 한줄평 ', visibility: 'PUBLIC' })).toEqual({ kind: 'save', text: '첫 한줄평', visibility: 'PUBLIC' });
    expect(planOneLineSave({ text: '', visibility: 'PRIVATE' })).toEqual({ kind: 'invalid', message: '한줄평을 입력해 주세요.' });
});
test('#75 S-51 기존 한줄평은 내용이나 공개 범위를 고치면 저장해요', () => {
    const current = { oneLine: '기존 한줄평', visibility: 'PRIVATE' as const };
    expect(planOneLineSave({ text: '고친 한줄평', visibility: 'PRIVATE' }, current)).toEqual({ kind: 'save', text: '고친 한줄평', visibility: 'PRIVATE' });
    expect(planOneLineSave({ text: '기존 한줄평', visibility: 'PUBLIC' }, current)).toEqual({ kind: 'save', text: '기존 한줄평', visibility: 'PUBLIC' });
});
test('#75 #91 S-51 기존 한줄평은 비우면 막고, 바꾸지 않으면 다시 쓰지 않도록 unchanged예요', () => {
    const current = { oneLine: '기존 한줄평', visibility: 'PRIVATE' as const };
    expect(planOneLineSave({ text: ' ', visibility: 'PRIVATE' }, current))
        .toEqual({ kind: 'invalid', message: '한줄평은 비울 수 없어요. 남길 한줄평을 입력해 주세요.' });
    expect(planOneLineSave({ text: ' 기존 한줄평 ', visibility: 'PRIVATE' }, current))
        .toEqual({ kind: 'unchanged' });
});
test.each([[5000, true], [5001, false]])('#75 FR-07 S-53 독후감 화면은 %i자 허용 여부가 %s예요', (count, success) => {
    expect(reportSchema.safeParse({ text: '가'.repeat(count) }).success).toBe(success);
});
test('#75 FR-08 S-53 독후감은 공백만 입력하면 저장할 수 없고 공개 범위를 생략하면 비공개예요', () => {
    expect(reportSchema.safeParse({ text: '	 ' }).success).toBe(false);
    expect(reportSchema.parse({ text: ' 독후감 ' })).toEqual({ text: '독후감', visibility: 'PRIVATE' });
});

const visibilities = (...values: ('PRIVATE' | 'PUBLIC')[]) => values.map(visibility => ({ visibility }));

test.each(['PRIVATE', 'PUBLIC'] as const)('#89 FR-08 S-31 S-81 감상이 없는 책은 기본 공개 범위 %s를 따라요', fallback => {
    expect(bookVisibility([], fallback)).toBe(fallback);
});
test('#89 FR-08 S-31 감상이 있으면 모두 공개일 때만 공개이고 저장값보다 감상이 우선해요', () => {
    expect(bookVisibility(visibilities('PUBLIC', 'PUBLIC'), 'PRIVATE')).toBe('PUBLIC');
    expect(bookVisibility(visibilities('PRIVATE'), 'PUBLIC')).toBe('PRIVATE');
    expect(bookVisibility(visibilities('PRIVATE', 'PUBLIC'), 'PUBLIC')).toBe('PRIVATE');
});
test('#89 FR-08 S-31 감상 공개 범위가 섞인 책만 제목 순으로 찾아요', () => {
    const books = [{ id: 'c', title: '하얀 책' }, { id: 'a', title: '데미안' }, { id: 'b', title: '같은 책' }, { id: 'd', title: '감상 없는 책' }];
    const reviews = [
        { bookId: 'c', visibility: 'PUBLIC' }, { bookId: 'c', visibility: 'PRIVATE' },
        { bookId: 'a', visibility: 'PRIVATE' }, { bookId: 'a', visibility: 'PUBLIC' }, { bookId: 'a', visibility: 'PUBLIC' },
        { bookId: 'b', visibility: 'PUBLIC' }, { bookId: 'b', visibility: 'PUBLIC' },
        { bookId: 'deleted-book', visibility: 'PUBLIC' }, { bookId: 'deleted-book', visibility: 'PRIVATE' },
    ] as const;
    expect(mixedVisibilityBooks(books, reviews).map(book => book.title)).toEqual(['데미안', '하얀 책']);
    expect(mixedVisibilityBooks(books, [])).toEqual([]);
});
test('#89 FR-08 S-31 공개로 바꿀 때만 확인하고 비공개로 바꿀 때는 확인하지 않아요', () => {
    expect(needsPublishConfirm('PRIVATE', 'PUBLIC', 1)).toBe(true);
    expect(needsPublishConfirm('PUBLIC', 'PRIVATE', 1)).toBe(false);
    expect(needsPublishConfirm('PUBLIC', 'PUBLIC', 2)).toBe(false);
});
test('#89 FR-08 S-31 감상이 없는 책은 공개로 바꿔도 공개될 감상이 없어 확인하지 않아요', () => {
    expect(needsPublishConfirm('PRIVATE', 'PUBLIC', 0)).toBe(false);
});

describe('#91 감상·문장 수정과 삭제 규칙', () => {
    test('S-53 독후감 수정은 비우면 막고, 바뀐 것이 없으면 unchanged이며, 고친 내용은 앞뒤 공백을 빼고 저장해요', () => {
        const current = { body: '처음 독후감' };
        expect(planReportSave('  ', current)).toEqual({ kind: 'invalid', message: '독후감은 비울 수 없어요. 지우려면 감상 목록에서 삭제해 주세요.' });
        expect(planReportSave(' 처음 독후감 ', current)).toEqual({ kind: 'unchanged' });
        expect(planReportSave(' 고친 독후감 ', current)).toEqual({ kind: 'save', text: '고친 독후감' });
        expect(planReportSave('가'.repeat(5001), current)).toEqual({ kind: 'invalid', message: '독후감은 5,000자 이내로 입력해 주세요.' });
    });
    test('S-53 새 독후감은 입력만 확인해요', () => {
        expect(planReportSave('')).toEqual({ kind: 'invalid', message: '독후감을 입력해 주세요.' });
        expect(planReportSave('새 독후감')).toEqual({ kind: 'save', text: '새 독후감' });
    });
    test('S-50 한 감상에 한줄평과 독후감이 함께 있으면 지우는 쪽만 비우고, 남는 내용이 없으면 감상을 삭제해요', () => {
        const both = { oneLine: '한줄평', body: '독후감' };
        expect(planReviewPartDelete(both, 'oneLine')).toEqual({ kind: 'clear', oneLine: null, body: '독후감' });
        expect(planReviewPartDelete(both, 'body')).toEqual({ kind: 'clear', oneLine: '한줄평', body: null });
        expect(planReviewPartDelete({ oneLine: '한줄평', body: null }, 'oneLine')).toEqual({ kind: 'delete' });
        expect(planReviewPartDelete({ oneLine: '  ', body: '독후감' }, 'body')).toEqual({ kind: 'delete' });
    });
    test('S-50 한줄평이 든 충돌 감상이 있을 때만 한줄평 수정·삭제를 막아요', () => {
        expect(hasOneLineConflict([])).toBe(false);
        expect(hasOneLineConflict([{ oneLine: null, conflict: { latest: { oneLine: null } } }])).toBe(false);
        expect(hasOneLineConflict([{ oneLine: '기기 한줄평', conflict: {} }])).toBe(true);
        expect(hasOneLineConflict([{ oneLine: null, conflict: { latest: { oneLine: '서버 한줄평' } } }])).toBe(true);
    });
});

test('#91 FR-08 S-50 감상을 지워 0개가 될 때만 지우기 직전의 책 공개 범위를 남겨요', () => {
    const pub = { visibility: 'PUBLIC' as const };
    const priv = { visibility: 'PRIVATE' as const };
    expect(visibilityToKeepAfterDelete([pub], [])).toBe('PUBLIC');
    expect(visibilityToKeepAfterDelete([pub, pub], [])).toBe('PUBLIC');
    expect(visibilityToKeepAfterDelete([pub, priv], [])).toBe('PRIVATE');
    expect(visibilityToKeepAfterDelete([pub, pub], [pub])).toBeNull();
    expect(visibilityToKeepAfterDelete([], [])).toBeNull();
});

describe('#95 S-50 독후감 번호와 날짜', () => {
    // KST 벽시계 시각을 타임스탬프로 바꾼다. 테스트를 돌리는 기기의 시간대와 무관하다.
    const kst = (year: number, month: number, day: number, hour = 0, minute = 0, second = 0, ms = 0) =>
        Date.UTC(year, month, day, hour, minute, second, ms) - KST_OFFSET_MS;
    test('먼저 쓴 독후감이 1번이고 화면에는 최신 작성 순으로 놓이며 한줄평만 든 감상은 세지 않아요', () => {
        const numbered = numberedBookReports([entry('a', '한줄평', null, 5), entry('b', null, '둘째', 20), entry('c', null, '첫째', 10), entry('d', null, '셋째', 30)]);
        expect(numbered.map(({ report, number }) => [report.id, number])).toEqual([['d', 3], ['b', 2], ['c', 1]]);
    });
    test('한줄평과 독후감이 함께 든 예전 감상도 독후감으로 세요', () => {
        const numbered = numberedBookReports([entry('a', '예전 한줄평', '예전 독후감', 10), entry('b', null, '새 독후감', 20)]);
        expect(numbered.map(({ report, number }) => [report.id, number])).toEqual([['b', 2], ['a', 1]]);
    });
    test('지우면 남은 것끼리 다시 매기고, 고쳐서 updatedAt만 바뀌면 번호가 그대로예요', () => {
        const rest = [entry('b', null, '둘째', 20), entry('c', null, '셋째', 30, 999)];
        expect(numberedBookReports(rest).map(({ report, number }) => [report.id, number])).toEqual([['c', 2], ['b', 1]]);
    });
    test('처음 쓴 시각이 같으면 ID 순으로 매기고 화면 순서는 번호의 역순이에요', () => {
        const numbered = numberedBookReports([entry('b', null, '독후감', 10), entry('a', null, '독후감', 10), entry('c', null, '독후감', 10)]);
        expect(numbered.map(({ report, number }) => [report.id, number])).toEqual([['c', 3], ['b', 2], ['a', 1]]);
        expect(bookReports([entry('b', null, '독후감', 10), entry('a', null, '독후감', 10)]).map(report => report.id)).toEqual(['b', 'a']);
    });
    test('카드 문구는 "독후감 1 · 2026. 11. 15." 형식이고 스크린리더는 "독후감 1, 2026년 11월 15일"로 읽어요', () => {
        expect(reportHeading(1, kst(2026, 10, 15, 9, 30))).toEqual({ text: '독후감 1 · 2026. 11. 15.', label: '독후감 1, 2026년 11월 15일' });
        expect(reportHeading(12, kst(2026, 0, 5))).toEqual({ text: '독후감 12 · 2026. 1. 5.', label: '독후감 12, 2026년 1월 5일' });
    });
    test('#146 S-50 감상 화면의 독후감 날짜는 번호 없이 "2026. 11. 15."이고 스크린리더는 "2026년 11월 15일"로 읽어요', () => {
        expect(reportDate(kst(2026, 10, 15, 9, 30))).toEqual({ text: '2026. 11. 15.', label: '2026년 11월 15일' });
        expect(reportDate(kst(2026, 10, 16, 0, 0)).text).toBe('2026. 11. 16.');
    });
    test('날짜는 기기 시간대와 상관없이 KST 자정을 경계로 바뀌어요', () => {
        expect(reportHeading(1, kst(2026, 10, 15, 23, 59, 59, 999)).text).toBe('독후감 1 · 2026. 11. 15.');
        expect(reportHeading(1, kst(2026, 10, 16, 0, 0)).text).toBe('독후감 1 · 2026. 11. 16.');
    });
});

describe('#146 S-50 독후감 미리보기와 전체 목록 나누기', () => {
    const reports = (count: number) => Array.from({ length: count }, (_, index) => index);
    test.each([[0, 0, false], [3, 3, false], [4, 3, true]])('FR-07 S-50 독후감 %i개면 감상 화면에 %i개를 보여 주고 전체 보기는 %s예요', (count, shown, more) => {
        expect(reportPreview(reports(count))).toEqual({ items: reports(shown), hasMore: more });
    });
    test('FR-07 S-50 전체 목록은 기기에서 20개씩 나눠 보여 주고 마지막 페이지에서 더 불러오기를 멈춰요', () => {
        expect(REPORT_PAGE_SIZE).toBe(20);
        expect(reportPage(reports(45), 1)).toEqual({ items: reports(20), hasMore: true });
        expect(reportPage(reports(45), 2)).toEqual({ items: reports(40), hasMore: true });
        expect(reportPage(reports(45), 3)).toEqual({ items: reports(45), hasMore: false });
        expect(reportPage(reports(20), 1)).toEqual({ items: reports(20), hasMore: false });
        expect(reportPage(reports(5), 0).items).toHaveLength(5);
    });
});
