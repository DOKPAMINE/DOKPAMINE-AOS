import { Alert, Platform, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import ReviewList from '../../../app/book/[id]/review';
import ReportList from '../../../app/book/[id]/review/reports';
import ReportDetail from '../../../app/book/[id]/review/reports/[reviewId]';
import OneLineWrite from '../../../app/book/[id]/review/one-line';
import ReportWrite from '../../../app/book/[id]/review/report';
import { initializeDatabase, prepareRecordDatabase } from '../../db/client';
import { createRecordRepository, type RecordRepository } from '../../db/repository';
import { memorySQLite } from '../../db/__tests__/sqliteAdapter';
import { tokenStorage } from '../../api/tokenStorage';
import { bookVisibilityPreferences, reviewPreferences } from '../../my/preferences';
import { colors, fontFamilies, radii, sizes, spacing, typography } from '../../theme';
import { KST_OFFSET_MS } from '../../domain/kstDate';
import { noteMinHeight } from '../styles';
import { roundIconSize } from '../ReportRow';

// #140: 제목 줄 < 아이콘 글꼴을 테스트에서 불러오지 않는다(다른 화면 테스트와 같은 방식).
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));
jest.mock('expo-sqlite/kv-store', () => {
    const store = new Map<string, string>();
    return { __esModule: true, default: { store,
        getItemSync: jest.fn((key: string) => store.get(key) ?? null), setItemSync: jest.fn((key: string, value: string) => { store.set(key, value); }) } };
});
jest.mock('../../api/tokenStorage', () => ({ tokenStorage: { getSession: jest.fn() } }));
jest.mock('../../db/client', () => ({ ...jest.requireActual('../../db/client'), initializeDatabase: jest.fn() }));
const bookId = '00000000-0000-4000-8000-000000000001';
const base = `/book/${bookId}/review`;
const routes = {
    'book/[id]/index': () => <Text>책 상세</Text>,
    'book/[id]/review/index': ReviewList,
    'book/[id]/review/reports/index': ReportList,
    'book/[id]/review/reports/[reviewId]': ReportDetail,
    'book/[id]/review/one-line': OneLineWrite,
    'book/[id]/review/report': ReportWrite,
};
let memory: ReturnType<typeof memorySQLite>;
let repository: RecordRepository;
beforeEach(async () => {
    memory = memorySQLite();
    const { db } = await prepareRecordDatabase(memory.sqlite);
    repository = createRecordRepository(db, () => 100000);
    repository.books.save({ id: bookId, title: '데미안', author: '헤르만 헤세', isbn: null, publisher: null,
        totalPages: 240, currentPage: 84, genre: '소설/시', status: 'READING', coverUrl: null, sideCoverUrl: null, yes24ProductUrl: null, catalogPending: false, completedCount: 0, completedAt: null });
    jest.mocked(initializeDatabase).mockResolvedValue({ db, repository });
    jest.mocked(tokenStorage.getSession).mockResolvedValue(null);
});
afterEach(() => { memory.connection.close(); jest.restoreAllMocks(); });

test('#75 #146 FR-07 S-50 빈 감상에서 한줄평·독후감 섹션의 쓰기로 각각 진입할 수 있어요', async () => {
    await renderRouter(routes, { initialUrl: base });
    expect(await screen.findByText('아직 한줄평이 없어요.')).toBeOnTheScreen();
    expect(screen.getByText('아직 독후감이 없어요. 책을 읽고 느낀 점을 남겨 주세요.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: '문장 추가' })).toBeNull();
    expect(screen.queryByRole('button', { name: '한줄평 수정' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: '한줄평 쓰기' }));
    expect(await screen.findByText('비공개로 저장돼요 · 책 상세에서 바꿀 수 있어요')).toBeOnTheScreen();
    await act(async () => router.back());
    await fireEvent.press(await screen.findByRole('button', { name: '독후감 쓰기' }));
    expect(await screen.findByLabelText('독후감')).toBeOnTheScreen();
});

test('#75 FR-07 NFR-04 S-50 한줄평을 저장하면 하나가 생기고 수정으로 열어 같은 한줄평을 고쳐요', async () => {
    await renderRouter(routes, { initialUrl: base });
    await fireEvent.press(await screen.findByRole('button', { name: '한줄평 쓰기' }));
    await fireEvent.changeText(await screen.findByLabelText('한줄평'), '처음 한줄평');
    await fireEvent.press(screen.getByRole('button', { name: '한줄평 저장' }));
    expect(await screen.findByText('처음 한줄평')).toBeOnTheScreen();
    expect(screen).toHavePathname(base);
    expect(screen.getByText('기기에 저장됨 · 동기화 대기')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: '한줄평 쓰기' })).toBeNull();
    const [first] = repository.reviews.list({ bookId });

    await fireEvent.press(screen.getByRole('button', { name: '한줄평 수정' }));
    expect(await screen.findByLabelText('한줄평')).toHaveDisplayValue('처음 한줄평');
    await fireEvent.changeText(screen.getByLabelText('한줄평'), '고친 한줄평');
    await fireEvent.press(screen.getByRole('button', { name: '한줄평 저장' }));
    expect(await screen.findByText('고친 한줄평')).toBeOnTheScreen();
    expect(repository.reviews.list({ bookId })).toEqual([expect.objectContaining({ id: first.id, oneLine: '고친 한줄평', body: null, syncPending: true })]);
});

test.each([
    ['한줄평', '한줄평 쓰기', 100, '한줄평은 100자 이내로 입력해 주세요.'],
    ['독후감', '독후감 쓰기', 5000, '독후감은 5,000자 이내로 입력해 주세요.'],
] as const)('FR-07 S-51 S-53 %s 길이 오류는 저장을 막고 수정 후 저장할 수 있어요', async (label, button, limit, message) => {
    await renderRouter(routes, { initialUrl: base });
    await fireEvent.press(await screen.findByRole('button', { name: button }));
    await fireEvent.changeText(await screen.findByLabelText(label), '가'.repeat(limit + 1));
    await fireEvent.press(screen.getByRole('button', { name: `${label} 저장` }));
    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(repository.reviews.list()).toHaveLength(0);
    await fireEvent.changeText(screen.getByLabelText(label), '가'.repeat(limit));
    await fireEvent.press(screen.getByRole('button', { name: `${label} 저장` }));
    expect(await screen.findByText('가'.repeat(limit))).toBeOnTheScreen();
});

test.each([
    ['한줄평 쓰기', '한줄평'], ['독후감 쓰기', '독후감'],
])('FR-07 D-03 S-51 S-53 %s 중 닫기를 취소하면 내용을 유지하고 확인하면 버려요', async (button, label) => {
    const alert = jest.spyOn(Alert, 'alert');
    await renderRouter(routes, { initialUrl: base });
    await fireEvent.press(await screen.findByRole('button', { name: button }));
    await fireEvent.changeText(await screen.findByLabelText(label), '작성 중인 내용');
    await fireEvent.press(screen.getByRole('button', { name: '뒤로 가기' }));
    expect(alert).toHaveBeenCalledWith('작성 중인 감상을 닫을까요?', expect.any(String), expect.any(Array));
    await act(async () => { alert.mock.calls[0][2]?.find(item => item.text === '계속 작성')?.onPress?.(); });
    expect(screen.getByLabelText(label)).toHaveDisplayValue('작성 중인 내용');
    await act(async () => { alert.mock.calls[0][2]?.find(item => item.text === '닫기')?.onPress?.(); });
    expect(screen).toHavePathname(base);
    expect(repository.reviews.list()).toHaveLength(0);
});

test('#75 D-03 S-51 한줄평 수정을 바꾸지 않고 닫으면 확인 없이 닫혀요', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    repository.reviews.save({ id: '00000000-0000-4000-8000-000000000009', bookId, oneLine: '기존 한줄평', body: null, visibility: 'PRIVATE', publishedAt: null });
    await renderRouter(routes, { initialUrl: base });
    await fireEvent.press(await screen.findByRole('button', { name: '한줄평 수정' }));
    await screen.findByLabelText('한줄평');
    await act(async () => router.back());
    expect(alert).not.toHaveBeenCalled();
    expect(screen).toHavePathname(base);
});

test('FR-07 D-03 S-53 Android 뒤로 이동도 작성 중 확인하고 빈 작성은 바로 닫혀요', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    await renderRouter(routes, { initialUrl: base });
    await fireEvent.press(await screen.findByRole('button', { name: '독후감 쓰기' }));
    await screen.findByLabelText('독후감');
    await act(async () => router.back());
    expect(alert).not.toHaveBeenCalled();
    await fireEvent.press(await screen.findByRole('button', { name: '독후감 쓰기' }));
    await fireEvent.changeText(await screen.findByLabelText('독후감'), '뒤로 가도 지켜 주세요.');
    await act(async () => router.back());
    expect(alert).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('독후감')).toHaveDisplayValue('뒤로 가도 지켜 주세요.');
});

test.each([['one-line', '한줄평'], ['report', '독후감']])('NFR-04 S-51 S-53 %s 저장 실패 시 내용을 보존하고 재시도해 한 번만 저장해요', async (route, label) => {
    await renderRouter(routes, { initialUrl: `${base}/${route}` });
    await fireEvent.changeText(await screen.findByLabelText(label), '보존할 감상');
    const save = jest.spyOn(repository.reviews, 'save').mockImplementationOnce(() => { throw new Error('SQLITE_FULL'); });
    await fireEvent.press(screen.getByRole('button', { name: `${label} 저장` }));
    expect(screen.getByRole('alert')).toHaveTextContent(/저장하지 못했어요\./);
    expect(screen.getByLabelText(label)).toHaveDisplayValue('보존할 감상');
    const firstId = save.mock.calls[0][0].id;
    await fireEvent.press(screen.getByRole('button', { name: `${label} 저장` }));
    expect(await screen.findByText('보존할 감상')).toBeOnTheScreen();
    expect(repository.reviews.list()).toHaveLength(1);
    expect(repository.reviews.list()[0].id).toBe(firstId);
});

test('FR-07 S-50 삭제된 책은 감상 작성 진입을 제공하지 않아요', async () => {
    repository.books.softDelete(bookId);
    await renderRouter(routes, { initialUrl: base });
    expect(await screen.findByText('책을 찾을 수 없어요. 삭제된 책인지 확인해 주세요.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: '한줄평 쓰기' })).toBeNull();
    expect(screen.queryByRole('button', { name: '독후감 쓰기' })).toBeNull();
});

test('NFR-04 S-50 저장소 오류에서 재시도할 수 있어요', async () => {
    jest.mocked(initializeDatabase).mockRejectedValueOnce(new Error('읽기 실패'));
    await renderRouter(routes, { initialUrl: base });
    expect(await screen.findByRole('alert')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '다시 시도해 주세요' }));
    expect(await screen.findByRole('button', { name: '한줄평 쓰기' })).toBeOnTheScreen();
});

test('NFR-05·09 S-50 서버 비공개 감상과 공개 초안을 보고 비공개로 다시 저장해요', async () => {
    const id = '00000000-0000-4000-8000-000000000003';
    repository.reviews.save({ id, bookId, oneLine: '기기 초안', body: null, visibility: 'PUBLIC', publishedAt: null });
    repository.reviews.markConflict(id);
    repository.reviews.setConflictLatest(id, { oneLine: '서버 최신 감상', body: null, visibility: 'PRIVATE', version: 3 });

    await renderRouter(routes, { initialUrl: base });
    expect(await screen.findByText('서버의 최신 감상 · 비공개')).toBeOnTheScreen();
    expect(screen.getByText('서버 최신 감상')).toBeOnTheScreen();
    expect(screen.getByText('기기 초안')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '초안을 비공개로 저장' }));
    expect(repository.reviews.get(id)).toMatchObject({ visibility: 'PRIVATE', serverVersion: 3, conflict: null, syncPending: true });
});

test('#75 S-50 맨 위에 최신 한줄평 하나, 그 아래에 독후감을 최신 작성 순으로 보여 줘요', async () => {
    let time = 100000;
    const timed = createRecordRepository((await prepareRecordDatabase(memory.sqlite)).db, () => time);
    const save = (id: string, oneLine: string | null, body: string | null) =>
        timed.reviews.save({ id: `00000000-0000-4000-8000-00000000001${id}`, bookId, oneLine, body, visibility: 'PRIVATE', publishedAt: null });
    save('1', '예전 한줄평', null);
    time += 1; save('2', null, '첫 독후감');
    time += 1; save('3', '최신 한줄평', null);
    time += 1; save('4', null, '둘째 독후감');
    await renderRouter(routes, { initialUrl: base });
    expect(await screen.findByText('최신 한줄평')).toBeOnTheScreen();
    expect(screen.queryByText('예전 한줄평')).toBeNull();
    const order = ['한줄평', '최신 한줄평', '독후감', '둘째 독후감', '첫 독후감'];
    const texts = screen.getAllByText(new RegExp(`^(${order.join('|')})$`)).map(node => node.props.children);
    expect(texts).toEqual(order);
});

test('#75 #89 FR-08 S-51 한줄평 쓰기 화면은 한줄평 칸 하나만 두고 공개 범위 선택 없이 책의 공개 범위로 만들어요', async () => {
    repository.reviews.save({ id: '00000000-0000-4000-8000-000000000013', bookId, oneLine: null, body: '공개한 독후감', visibility: 'PUBLIC', publishedAt: null });
    await renderRouter(routes, { initialUrl: `${base}/one-line` });
    expect(await screen.findByText('한줄평 쓰기')).toBeOnTheScreen();
    expect(screen.queryByLabelText('독후감')).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByText('공개로 저장돼요 · 책 상세에서 바꿀 수 있어요')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('한줄평'), '처음 남기는 한줄평');
    await fireEvent.press(screen.getByRole('button', { name: '한줄평 저장' }));
    expect(await screen.findByText('처음 남기는 한줄평')).toBeOnTheScreen();
    expect(repository.reviews.list({ bookId }).find(review => review.oneLine))
        .toEqual(expect.objectContaining({ oneLine: '처음 남기는 한줄평', body: null, visibility: 'PUBLIC', syncPending: true }));
});

test('#75 S-51 한줄평 수정은 기존 한줄평을 채워 열고 같은 감상을 고쳐요', async () => {
    const id = '00000000-0000-4000-8000-000000000006';
    repository.reviews.save({ id, bookId, oneLine: '기존 한줄평', body: null, visibility: 'PUBLIC', publishedAt: null });
    await renderRouter(routes, { initialUrl: `${base}/one-line` });
    expect(await screen.findByText('한줄평 수정')).toBeOnTheScreen();
    expect(screen.getByLabelText('한줄평')).toHaveDisplayValue('기존 한줄평');
    expect(screen.getByText(/^공개로 저장돼요/)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('한줄평'), '고친 한줄평');
    await fireEvent.press(screen.getByRole('button', { name: '한줄평 저장' }));
    expect(await screen.findByText('고친 한줄평')).toBeOnTheScreen();
    expect(repository.reviews.list({ bookId })).toEqual([expect.objectContaining({ id, oneLine: '고친 한줄평', visibility: 'PUBLIC' })]);
});

test('#75 NFR-05 S-51 고치던 한줄평이 편집 중 충돌하면 다른 감상을 고치거나 새로 만들지 않아요', async () => {
    const older = '00000000-0000-4000-8000-000000000010';
    const id = '00000000-0000-4000-8000-000000000011';
    let time = 100000;
    const timed = createRecordRepository((await prepareRecordDatabase(memory.sqlite)).db, () => time);
    timed.reviews.save({ id: older, bookId, oneLine: '예전 한줄평', body: null, visibility: 'PRIVATE', publishedAt: null });
    time += 1;
    timed.reviews.save({ id, bookId, oneLine: '기존 한줄평', body: '함께 쓴 독후감', visibility: 'PRIVATE', publishedAt: null });
    const olderBefore = repository.reviews.get(older);
    await renderRouter(routes, { initialUrl: `${base}/one-line` });
    expect(await screen.findByLabelText('한줄평')).toHaveDisplayValue('기존 한줄평');
    await act(async () => repository.reviews.markConflict(id));
    await fireEvent.changeText(screen.getByLabelText('한줄평'), '고친 한줄평');
    await fireEvent.press(screen.getByRole('button', { name: '한줄평 저장' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/고치던 한줄평이 서버 기록과 달라졌거나 삭제됐어요\./);
    expect(repository.reviews.list({ bookId })).toHaveLength(2);
    expect(repository.reviews.get(older)).toEqual(olderBefore);
    expect(repository.reviews.get(id)).toMatchObject({ oneLine: '기존 한줄평', body: '함께 쓴 독후감' });
});

test('#75 S-51 독후감과 함께 쓴 예전 감상의 한줄평을 고쳐도 독후감은 그대로예요', async () => {
    const id = '00000000-0000-4000-8000-000000000012';
    repository.reviews.save({ id, bookId, oneLine: '기존 한줄평', body: '함께 쓴 독후감', visibility: 'PRIVATE', publishedAt: null });
    await renderRouter(routes, { initialUrl: `${base}/one-line` });
    await fireEvent.changeText(await screen.findByLabelText('한줄평'), '고친 한줄평');
    await fireEvent.press(screen.getByRole('button', { name: '한줄평 저장' }));
    expect(await screen.findByText('고친 한줄평')).toBeOnTheScreen();
    expect(repository.reviews.list({ bookId })).toEqual([expect.objectContaining({ id, oneLine: '고친 한줄평', body: '함께 쓴 독후감' })]);
});

test('#75 #146 S-51 S-53 한줄평·독후감을 비우면 저장 버튼을 누를 수 없어요', async () => {
    const id = '00000000-0000-4000-8000-000000000007';
    const before = repository.reviews.save({ id, bookId, oneLine: '기존 한줄평', body: null, visibility: 'PRIVATE', publishedAt: null });
    await renderRouter(routes, { initialUrl: `${base}/one-line` });
    await fireEvent.changeText(await screen.findByLabelText('한줄평'), '   ');
    expect(screen.getByRole('button', { name: '한줄평 저장' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: '한줄평 저장' }));
    expect(repository.reviews.get(id)).toEqual(before);
    await act(async () => router.push(`${base}/report`));
    expect(await screen.findByRole('button', { name: '독후감 저장' })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('독후감'), '새 독후감');
    expect(screen.getByRole('button', { name: '독후감 저장' })).toBeEnabled();
});

test('#75 FR-08 S-53 독후감 쓰기 화면은 독후감 칸 하나만 두고 저장할 때마다 한줄평을 건드리지 않고 새로 쌓아요', async () => {
    const oneLineId = '00000000-0000-4000-8000-000000000008';
    const oneLine = repository.reviews.save({ id: oneLineId, bookId, oneLine: '기존 한줄평', body: null, visibility: 'PRIVATE', publishedAt: null });
    await renderRouter(routes, { initialUrl: `${base}/report` });
    for (const body of ['첫 독후감', '둘째 독후감']) {
        if (body !== '첫 독후감') await act(async () => router.push(`${base}/report`));
        await fireEvent.changeText(await screen.findByLabelText('독후감'), body);
        expect(screen.queryByLabelText('한줄평')).toBeNull();
        expect(screen.queryByRole('radio')).toBeNull();
        await fireEvent.press(screen.getByRole('button', { name: '독후감 저장' }));
        expect(await screen.findByText(body)).toBeOnTheScreen();
    }
    expect(repository.reviews.get(oneLineId)).toEqual(oneLine);
    const reports = repository.reviews.list({ bookId }).filter(review => review.body);
    expect(reports.map(({ oneLine: line, body, visibility }) => ({ line, body, visibility })).sort((a, b) => a.body!.localeCompare(b.body!)))
        .toEqual([{ line: null, body: '둘째 독후감', visibility: 'PRIVATE' }, { line: null, body: '첫 독후감', visibility: 'PRIVATE' }]);
});

test.each([
    ['PUBLIC', ['PUBLIC'], 'PUBLIC'],
    ['PRIVATE', ['PRIVATE'], 'PRIVATE'],
] as const)('#89 FR-08 S-53 %s 책에 새로 쓴 독후감은 책의 공개 범위를 따라 저장해요', async (_name, existing, expected) => {
    existing.forEach((visibility, index) => repository.reviews.save({ id: `00000000-0000-4000-8000-00000000002${index}`, bookId,
        oneLine: index === 0 ? '기존 한줄평' : null, body: index === 0 ? null : '기존 독후감', visibility, publishedAt: null }));
    await renderRouter(routes, { initialUrl: `${base}/report` });
    expect(await screen.findByText(expected === 'PUBLIC' ? /^공개로 저장돼요/ : /^비공개로 저장돼요/)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('독후감'), '새 독후감');
    await fireEvent.press(screen.getByRole('button', { name: '독후감 저장' }));
    expect(await screen.findByText('새 독후감')).toBeOnTheScreen();
    expect(repository.reviews.list({ bookId }).find(review => review.body === '새 독후감')).toMatchObject({ visibility: expected, syncPending: true });
});

test('#89 FR-08 S-51 S-53 감상이 없는 책의 첫 감상은 기기에 저장한 책별 값을 따르고 다음부터는 감상들의 공개 범위를 따라요', async () => {
    jest.mocked(tokenStorage.getSession).mockResolvedValue({ accessToken: 'token', expiresAt: '2099-01-01T00:00:00Z', userId: 'reader' });
    reviewPreferences.save('reader', 'PRIVATE');
    bookVisibilityPreferences.save('reader', bookId, 'PUBLIC');
    await renderRouter(routes, { initialUrl: `${base}/report` });
    expect(await screen.findByText(/^공개로 저장돼요/)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('독후감'), '첫 독후감');
    await fireEvent.press(screen.getByRole('button', { name: '독후감 저장' }));
    expect(await screen.findByText('첫 독후감')).toBeOnTheScreen();
    expect(repository.reviews.list({ bookId })).toEqual([expect.objectContaining({ body: '첫 독후감', visibility: 'PUBLIC' })]);

    // 감상이 생긴 뒤에는 책별 저장값이 아니라 감상들의 공개 범위로 판단한다.
    repository.reviews.setBookVisibility(bookId, 'PRIVATE');
    await act(async () => router.push(`${base}/one-line`));
    expect(await screen.findByText(/^비공개로 저장돼요/)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('한줄평'), '첫 한줄평');
    await fireEvent.press(screen.getByRole('button', { name: '한줄평 저장' }));
    expect(await screen.findByText('첫 한줄평')).toBeOnTheScreen();
    expect(repository.reviews.list({ bookId }).find(review => review.oneLine)).toMatchObject({ visibility: 'PRIVATE', syncPending: true });
});

describe('#91 감상 수정과 삭제', () => {
    const reportId = '00000000-0000-4000-8000-000000000031';
    const oneLineId = '00000000-0000-4000-8000-000000000033';
    const pressAlert = async (alert: jest.SpyInstance, text: string) => {
        const buttons = alert.mock.calls.at(-1)?.[2] as { text: string; onPress?: () => void }[];
        await act(async () => { buttons.find(item => item.text === text)?.onPress?.(); });
    };

    test('#146 FR-07 S-50 S-53 독후감 상세의 수정은 기존 본문을 채워 열고 저장하면 상세로 돌아와 같은 독후감이 바뀌어요', async () => {
        repository.reviews.save({ id: reportId, bookId, oneLine: null, body: '처음 독후감', visibility: 'PUBLIC', publishedAt: null });
        await renderRouter(routes, { initialUrl: base });
        await fireEvent.press(await screen.findByRole('button', { name: /^독후감 1, 처음 독후감, / }));
        await fireEvent.press(await screen.findByRole('button', { name: '독후감 수정' }));
        expect(await screen.findByText('독후감 수정')).toBeOnTheScreen();
        expect(screen.getByLabelText('독후감')).toHaveDisplayValue('처음 독후감');
        expect(screen.queryByRole('radio')).toBeNull();
        expect(screen.getByText(/^공개로 저장돼요/)).toBeOnTheScreen();
        await fireEvent.changeText(screen.getByLabelText('독후감'), '고친 독후감');
        await fireEvent.press(screen.getByRole('button', { name: '독후감 저장' }));
        expect(await screen.findByText('고친 독후감')).toBeOnTheScreen();
        expect(screen).toHavePathname(`${base}/reports/${reportId}`);
        expect(repository.reviews.list({ bookId })).toEqual([expect.objectContaining({ id: reportId, body: '고친 독후감', visibility: 'PUBLIC', syncPending: true })]);
    });

    test.each([
        ['한줄평', 'one-line', '한줄평', ' 기존 한줄평 '],
        ['독후감', `report?reviewId=${reportId}`, '독후감', ' 처음 독후감 '],
    ])('NFR-05 #146 S-51 S-53 %s 수정에서 바뀐 것이 없으면(앞뒤 공백만 달라도) 저장 버튼을 누를 수 없고 DB에 다시 쓰지 않아요', async (kind, route, label, retyped) => {
        const review = kind === '한줄평'
            ? repository.reviews.save({ id: oneLineId, bookId, oneLine: '기존 한줄평', body: null, visibility: 'PUBLIC', publishedAt: null })
            : repository.reviews.save({ id: reportId, bookId, oneLine: null, body: '처음 독후감', visibility: 'PUBLIC', publishedAt: null });
        // 동기화가 끝난 기록이라야 syncPending이 다시 켜지지 않는지 확인할 수 있다.
        repository.reviews.markSynced(review.id, review.localVersion);
        const before = repository.reviews.get(review.id);
        const alert = jest.spyOn(Alert, 'alert');
        const notify = jest.fn();
        repository.subscribe(notify);
        await renderRouter(routes, { initialUrl: `${base}/${route}` });
        // 앞뒤 공백만 다르게 다시 입력해도 바뀐 것이 없다.
        expect(await screen.findByRole('button', { name: `${label} 저장` })).toBeDisabled();
        await fireEvent.changeText(screen.getByLabelText(label), retyped);
        expect(screen.getByRole('button', { name: `${label} 저장` })).toBeDisabled();
        await fireEvent.press(screen.getByRole('button', { name: `${label} 저장` }));
        expect(screen).toHavePathname(`${base}/${route.split('?')[0]}`);
        expect(screen.queryByRole('alert')).toBeNull();
        expect(alert).not.toHaveBeenCalled();
        expect(notify).not.toHaveBeenCalled();
        expect(repository.reviews.get(review.id)).toEqual(before);
        expect(before).toMatchObject({ syncPending: false });
    });

    test('#146 NFR-04 S-50 S-51 한줄평 카드를 눌러 연 수정 화면에서 삭제하면 확인 뒤 감상으로 돌아가 동기화 대기 tombstone이 돼요', async () => {
        repository.reviews.save({ id: oneLineId, bookId, oneLine: '지울 한줄평', body: null, visibility: 'PRIVATE', publishedAt: null });
        const alert = jest.spyOn(Alert, 'alert');
        await renderRouter(routes, { initialUrl: base });
        expect(await screen.findByText('지울 한줄평')).toBeOnTheScreen();
        expect(screen.queryByRole('button', { name: '한줄평 삭제' })).toBeNull();
        await fireEvent.press(screen.getByRole('button', { name: '한줄평 수정' }));
        await fireEvent.press(await screen.findByRole('button', { name: '한줄평 삭제' }));
        expect(alert).toHaveBeenLastCalledWith('삭제할까요?', '되돌릴 수 없어요.', expect.any(Array));
        await pressAlert(alert, '취소');
        expect(screen.getByLabelText('한줄평')).toHaveDisplayValue('지울 한줄평');
        expect(repository.reviews.get(oneLineId, true)).toMatchObject({ deleted: false });

        await fireEvent.press(screen.getByRole('button', { name: '한줄평 삭제' }));
        await pressAlert(alert, '삭제');
        expect(await screen.findByText('아직 한줄평이 없어요.')).toBeOnTheScreen();
        expect(screen).toHavePathname(base);
        expect(screen.queryByText('지울 한줄평')).toBeNull();
        expect(repository.reviews.get(oneLineId, true)).toMatchObject({ deleted: true, syncPending: true });
    });

    test('#146 NFR-04 S-50 독후감 상세의 삭제는 취소하면 그대로이고 삭제하면 감상으로 돌아가 목록에서 사라져요', async () => {
        repository.reviews.save({ id: reportId, bookId, oneLine: null, body: '지울 독후감', visibility: 'PRIVATE', publishedAt: null });
        const alert = jest.spyOn(Alert, 'alert');
        await renderRouter(routes, { initialUrl: base });
        await fireEvent.press(await screen.findByRole('button', { name: /^독후감 1, 지울 독후감, / }));
        await fireEvent.press(await screen.findByRole('button', { name: '독후감 삭제' }));
        expect(alert).toHaveBeenLastCalledWith('삭제할까요?', '되돌릴 수 없어요.', expect.any(Array));
        await pressAlert(alert, '취소');
        expect(screen.getByText('지울 독후감')).toBeOnTheScreen();
        expect(repository.reviews.get(reportId, true)).toMatchObject({ deleted: false });

        await fireEvent.press(screen.getByRole('button', { name: '독후감 삭제' }));
        await pressAlert(alert, '삭제');
        expect(await screen.findByText('아직 독후감이 없어요. 책을 읽고 느낀 점을 남겨 주세요.')).toBeOnTheScreen();
        expect(screen).toHavePathname(base);
        expect(screen.queryByText('지울 독후감')).toBeNull();
        expect(repository.reviews.get(reportId, true)).toMatchObject({ deleted: true, syncPending: true });
    });

    test('S-50 S-51 한줄평과 독후감이 함께 든 예전 감상에서 한줄평만 지우면 독후감은 남아요', async () => {
        repository.reviews.save({ id: oneLineId, bookId, oneLine: '함께 쓴 한줄평', body: '함께 쓴 독후감', visibility: 'PRIVATE', publishedAt: null });
        const alert = jest.spyOn(Alert, 'alert');
        await renderRouter(routes, { initialUrl: `${base}/one-line` });
        await fireEvent.press(await screen.findByRole('button', { name: '한줄평 삭제' }));
        await pressAlert(alert, '삭제');
        expect(await screen.findByText('함께 쓴 독후감')).toBeOnTheScreen();
        expect(screen.queryByText('함께 쓴 한줄평')).toBeNull();
        expect(screen.getByText('함께 쓴 독후감')).toBeOnTheScreen();
        expect(screen.getByRole('button', { name: '한줄평 쓰기' })).toBeOnTheScreen();
        expect(repository.reviews.get(oneLineId)).toMatchObject({ oneLine: null, body: '함께 쓴 독후감', syncPending: true });
    });

    test('NFR-05 S-50 한줄평이 든 충돌 감상이 있으면 한줄평 수정·삭제를 막고 이유를 보여 줘요', async () => {
        const conflictId = '00000000-0000-4000-8000-000000000034';
        repository.reviews.save({ id: oneLineId, bookId, oneLine: '보이는 한줄평', body: null, visibility: 'PRIVATE', publishedAt: null });
        repository.reviews.save({ id: conflictId, bookId, oneLine: '충돌한 한줄평', body: null, visibility: 'PRIVATE', publishedAt: null });
        repository.reviews.markConflict(conflictId);
        const alert = jest.spyOn(Alert, 'alert');
        await renderRouter(routes, { initialUrl: base });
        const card = await screen.findByRole('button', { name: '한줄평 수정' });
        expect(card).toBeDisabled();
        await fireEvent.press(card);
        expect(alert).not.toHaveBeenCalled();
        expect(screen).toHavePathname(base);
        expect(screen.getByText('동기화 충돌을 먼저 해결하면 수정·삭제할 수 있어요.')).toBeOnTheScreen();
        expect(screen.getByText('충돌을 해결하면 이 감상을 수정·삭제할 수 있어요.')).toBeOnTheScreen();
    });

    test('#146 NFR-05 S-51 수정 화면을 연 뒤 한줄평 충돌이 생기면 삭제하지 않고 안내해요', async () => {
        const conflictId = '00000000-0000-4000-8000-000000000035';
        repository.reviews.save({ id: oneLineId, bookId, oneLine: '보이는 한줄평', body: null, visibility: 'PRIVATE', publishedAt: null });
        const alert = jest.spyOn(Alert, 'alert');
        await renderRouter(routes, { initialUrl: `${base}/one-line` });
        await screen.findByLabelText('한줄평');
        await act(async () => {
            repository.reviews.save({ id: conflictId, bookId, oneLine: '충돌한 한줄평', body: null, visibility: 'PRIVATE', publishedAt: null });
            repository.reviews.markConflict(conflictId);
        });
        await fireEvent.press(screen.getByRole('button', { name: '한줄평 삭제' }));
        await pressAlert(alert, '삭제');
        expect(screen.getByRole('alert')).toHaveTextContent('동기화 충돌을 먼저 해결하면 한줄평을 지울 수 있어요. 닫고 감상 목록에서 확인해 주세요.');
        expect(screen).toHavePathname(`${base}/one-line`);
        expect(repository.reviews.get(oneLineId)).toMatchObject({ oneLine: '보이는 한줄평', deleted: false });
    });

    test('NFR-05 S-50 한줄평 충돌만 남은 책은 새 한줄평 쓰기도 막아 한줄평이 둘이 되지 않게 해요', async () => {
        repository.reviews.save({ id: oneLineId, bookId, oneLine: '충돌한 한줄평', body: null, visibility: 'PRIVATE', publishedAt: null });
        repository.reviews.markConflict(oneLineId);
        await renderRouter(routes, { initialUrl: base });
        expect(await screen.findByRole('button', { name: '한줄평 쓰기' })).toBeDisabled();
        expect(screen.getByText('동기화 충돌을 먼저 해결하면 한줄평을 쓸 수 있어요.')).toBeOnTheScreen();
    });

    test('NFR-05 S-53 고치던 독후감이 편집 중 충돌하면 저장하지 않고 안내해요', async () => {
        repository.reviews.save({ id: reportId, bookId, oneLine: null, body: '처음 독후감', visibility: 'PRIVATE', publishedAt: null });
        await renderRouter(routes, { initialUrl: `${base}/report?reviewId=${reportId}` });
        await fireEvent.changeText(await screen.findByLabelText('독후감'), '고친 독후감');
        await act(async () => repository.reviews.markConflict(reportId));
        await fireEvent.press(screen.getByRole('button', { name: '독후감 저장' }));
        expect(screen.getByRole('alert')).toHaveTextContent(/고치던 독후감이 서버 기록과 달라졌거나 삭제됐어요\./);
        expect(repository.reviews.get(reportId)).toMatchObject({ body: '처음 독후감' });
        expect(repository.reviews.list({ bookId })).toHaveLength(1);
    });

    test.each([
        ['한줄평', 'one-line', '한줄평 저장', /고치던 한줄평이 서버 기록과 달라졌거나 삭제됐어요\./],
        ['독후감', `report?reviewId=${reportId}`, '독후감 저장', /고치던 독후감이 서버 기록과 달라졌거나 삭제됐어요\./],
    ])('NFR-05 S-51 S-53 %s을 고치던 중 충돌했으면 닫지 않고 충돌을 안내해요', async (kind, route, button, message) => {
        const id = kind === '한줄평' ? oneLineId : reportId;
        repository.reviews.save({ id, bookId, oneLine: kind === '한줄평' ? '기존 한줄평' : null, body: kind === '한줄평' ? null : '처음 독후감',
            visibility: 'PRIVATE', publishedAt: null });
        await renderRouter(routes, { initialUrl: `${base}/${route}` });
        await screen.findByRole('button', { name: button });
        // #146 바뀐 것이 없으면 저장 버튼이 막히므로 내용을 고친 뒤 충돌을 일으킨다.
        await fireEvent.changeText(screen.getByLabelText(kind), `고친 ${kind}`);
        await act(async () => repository.reviews.markConflict(id));
        await fireEvent.press(screen.getByRole('button', { name: button }));
        expect(screen.getByRole('alert')).toHaveTextContent(message);
        expect(screen).toHavePathname(`${base}/${route.split('?')[0]}`);
    });

    test('S-53 없는 독후감을 고치려 하면 쓰기 화면 대신 안내하고, #146 없는 독후감 상세도 안내해요', async () => {
        await renderRouter(routes, { initialUrl: `${base}/report?reviewId=${reportId}` });
        expect(await screen.findByText('고칠 독후감을 찾을 수 없어요. 삭제됐거나 동기화 충돌 중인지 감상 목록에서 확인해 주세요.')).toBeOnTheScreen();
        await act(async () => router.push(`${base}/reports/${reportId}`));
        expect(await screen.findByText('독후감을 찾을 수 없어요. 삭제됐거나 동기화 충돌 중인지 감상 화면에서 확인해 주세요.')).toBeOnTheScreen();
        expect(screen.queryByRole('button', { name: '독후감 삭제' })).toBeNull();
    });
});

describe('#91 FR-08 마지막 감상을 지울 때 책 공개 범위 보존', () => {
    const signIn = (userId: string) => jest.mocked(tokenStorage.getSession)
        .mockResolvedValue({ accessToken: 'token', expiresAt: '2099-01-01T00:00:00Z', userId });
    const save = (id: string, oneLine: string | null, body: string | null, visibility: 'PRIVATE' | 'PUBLIC') =>
        repository.reviews.save({ id, bookId, oneLine, body, visibility, publishedAt: null });
    // #146부터 한줄평 삭제는 한줄평 수정 화면, 독후감 삭제는 독후감 상세에 있다.
    const deleteBy = async (button: string) => {
        const alert = jest.spyOn(Alert, 'alert');
        await fireEvent.press(await screen.findByRole('button', { name: button }));
        const buttons = alert.mock.calls.at(-1)?.[2] as { text: string; onPress?: () => void }[];
        await act(async () => { buttons.find(item => item.text === '삭제')?.onPress?.(); });
    };

    test.each([
        ['한줄평 삭제', '00000000-0000-4000-8000-000000000041', '공개 한줄평', null],
        ['독후감 삭제', '00000000-0000-4000-8000-000000000042', null, '공개 독후감'],
    ] as const)('S-50 S-81 %s으로 감상이 0개가 되면 공개였던 책은 S-81 기본값을 바꿔도 다음 감상이 공개예요', async (button, id, oneLine, body) => {
        signIn('keeper');
        reviewPreferences.save('keeper', 'PRIVATE');
        save(id, oneLine, body, 'PUBLIC');
        await renderRouter(routes, { initialUrl: body ? `${base}/reports/${id}` : `${base}/one-line` });
        await deleteBy(button);
        await waitFor(() => expect(bookVisibilityPreferences.load('keeper', bookId)).toBe('PUBLIC'));
        expect(repository.reviews.list({ bookId })).toEqual([]);

        // 기본값을 다시 바꿔도 이 책은 지우기 직전의 공개 범위를 따른다.
        reviewPreferences.save('keeper', 'PRIVATE');
        await act(async () => router.push(`${base}/report`));
        expect(await screen.findByText(/^공개로 저장돼요/)).toBeOnTheScreen();
    });

    test('S-50 감상이 남아 있으면 독후감을 지워도 책별 값을 남기지 않아요', async () => {
        signIn('remaining');
        save('00000000-0000-4000-8000-000000000043', '남는 한줄평', null, 'PUBLIC');
        save('00000000-0000-4000-8000-000000000044', null, '지울 독후감', 'PUBLIC');
        await renderRouter(routes, { initialUrl: `${base}/reports/00000000-0000-4000-8000-000000000044` });
        await deleteBy('독후감 삭제');
        expect(await screen.findByText('남는 한줄평')).toBeOnTheScreen();
        expect(screen.queryByText('지울 독후감')).toBeNull();
        await act(async () => { await Promise.resolve(); });
        expect(bookVisibilityPreferences.load('remaining', bookId)).toBeNull();
    });

    test('S-50 공개 범위가 섞인 책에서 마지막 감상들을 지우면 공개되지 않은 감상이 있던 사실대로 비공개를 남겨요', async () => {
        signIn('mixed');
        reviewPreferences.save('mixed', 'PUBLIC');
        save('00000000-0000-4000-8000-000000000046', '공개 한줄평', null, 'PUBLIC');
        save('00000000-0000-4000-8000-000000000047', '비공개 한줄평', null, 'PRIVATE');
        await renderRouter(routes, { initialUrl: `${base}/one-line` });
        await deleteBy('한줄평 삭제');
        await waitFor(() => expect(bookVisibilityPreferences.load('mixed', bookId)).toBe('PRIVATE'));
    });
});

test('#91 #146 S-50 S-51 감상·한줄평 수정·독후감 상세의 버튼은 가로·세로 모두 44dp 이상이고 버튼 역할과 이름이 있어요', async () => {
    repository.reviews.save({ id: '00000000-0000-4000-8000-000000000051', bookId, oneLine: '한줄평', body: null, visibility: 'PRIVATE', publishedAt: null });
    ['2', '3', '4', '5', '6', '7'].forEach(n => repository.reviews.save({ id: `00000000-0000-4000-8000-00000000005${n}`, bookId, oneLine: null, body: `독후감 ${n}`,
        visibility: 'PRIVATE', publishedAt: null }));
    await renderRouter(routes, { initialUrl: base });
    expect(sizes.minTouch).toBeGreaterThanOrEqual(44);
    expect(await screen.findByRole('button', { name: '독후감 쓰기' })).toHaveStyle({ minHeight: sizes.minTouch, minWidth: sizes.minTouch });
    expect(screen.getByRole('button', { name: '독후감 전체 보기, 6개' })).toHaveStyle({ minHeight: sizes.minTouch });
    // 연필 + "수정"은 한 버튼이고 누르는 영역이 가로·세로 44dp 이상이다.
    expect(screen.getByRole('button', { name: '한줄평 수정' })).toHaveStyle({ minHeight: sizes.minTouch, minWidth: sizes.minTouch });
    expect(screen.getByTestId('one-line-card')).toHaveStyle({ minHeight: sizes.minTouch });
    screen.getAllByTestId('report-row').forEach(row => expect(row).toHaveStyle({ minHeight: sizes.minTouch }));
    await act(async () => router.push(`${base}/one-line`));
    // #146 한줄평 수정 화면의 휴지통도 동그란 배경(지름 36) 아이콘이고 원 크기 + 양쪽 hitSlop이 44dp 이상이다.
    const trash = await screen.findByRole('button', { name: '한줄평 삭제' });
    expect(trash).toHaveStyle({ width: roundIconSize, height: roundIconSize, backgroundColor: colors.surface.chip });
    expect(roundIconSize + trash.props.hitSlop * 2).toBeGreaterThanOrEqual(sizes.minTouch);
    expect(within(screen.getByTestId('screen-header')).getByRole('button', { name: '한줄평 삭제' })).toBe(trash);
    await act(async () => router.push(`${base}/reports/00000000-0000-4000-8000-000000000052`));
    // #146 상세의 연필·휴지통은 지름 36 chip 원 배경 아이콘이고, 원 크기 + 양쪽 hitSlop이 44dp 이상이며 제목 줄(44)보다 크지 않다.
    for (const name of ['독후감 수정', '독후감 삭제']) {
        const button = await screen.findByRole('button', { name });
        expect(button).toHaveStyle({ width: roundIconSize, height: roundIconSize, backgroundColor: colors.surface.chip, borderRadius: radii.pill });
        expect(roundIconSize + button.props.hitSlop * 2).toBeGreaterThanOrEqual(sizes.minTouch);
        expect(roundIconSize).toBeLessThanOrEqual(sizes.minTouch);
        expect(StyleSheet.flatten(within(button).getByTestId(`${button.props.testID}-icon`, { includeHiddenElements: true }).props.style))
            .toMatchObject({ color: colors.text.muted, fontSize: sizes.icon * 0.75 });
    }
    expect(screen.getByTestId('screen-header')).toHaveStyle({ height: sizes.minTouch });
    expect(screen.getByRole('button', { name: '독후감 수정' }).parent).toHaveStyle({ gap: spacing.sm });
});

describe('#95 #146 S-50 독후감 번호와 날짜', () => {
    // KST 벽시계 시각을 타임스탬프로 바꾼다. 테스트를 돌리는 기기의 시간대와 무관하다.
    const kst = (year: number, month: number, day: number, hour = 0, minute = 0, second = 0, ms = 0) =>
        Date.UTC(year, month, day, hour, minute, second, ms) - KST_OFFSET_MS;
    const id = (n: number) => `00000000-0000-4000-8000-00000000005${n}`;
    let time: number;
    let timed: RecordRepository;
    beforeEach(async () => {
        time = kst(2026, 10, 1, 21, 0);
        timed = createRecordRepository((await prepareRecordDatabase(memory.sqlite)).db, () => time);
    });
    const save = (n: number, oneLine: string | null, body: string | null, at: number) => {
        time = at;
        timed.reviews.save({ id: id(n), bookId, oneLine, body, visibility: 'PRIVATE', publishedAt: null });
    };
    // 행마다 "독후감 N"과 맨 아래 날짜를 "독후감 N | 날짜"로 모은다.
    const textOf = (node: ReturnType<typeof screen.getByText>) => [node.props.children].flat().join('');
    const headings = () => screen.getAllByTestId('report-row').map(row =>
        `${textOf(within(row).getByText(/^독후감 \d+$/))} | ${textOf(within(row).getByText(/^\d{4}\. \d+\. \d+\.$/))}`);

    test('FR-07 S-50 먼저 쓴 독후감이 1번이고 최신이 위에 오며 스크린리더는 번호와 날짜를 말로 읽어요', async () => {
        save(1, '예전 한줄평', '함께 쓴 독후감', kst(2026, 10, 1, 21, 0));
        save(2, null, '둘째 독후감', kst(2026, 10, 15, 8, 0));
        await renderRouter(routes, { initialUrl: base });
        await screen.findByText('둘째 독후감');
        expect(headings()).toEqual(['독후감 2 | 2026. 11. 15.', '독후감 1 | 2026. 11. 1.']);
        expect(screen.getByLabelText(/^독후감 2, 둘째 독후감, 2026년 11월 15일$/)).toBeOnTheScreen();
        expect(screen.getByLabelText(/^독후감 1, 함께 쓴 독후감, 2026년 11월 1일$/)).toBeOnTheScreen();
    });

    test('FR-07 S-50 독후감을 고쳐도 번호와 날짜가 그대로이고 상세와 전체 목록도 같은 번호를 보여 줘요', async () => {
        save(1, null, '첫 독후감', kst(2026, 10, 1, 21, 0));
        save(2, null, '둘째 독후감', kst(2026, 10, 15, 8, 0));
        time = kst(2026, 10, 20, 9, 0);
        timed.reviews.updateReport(id(1), '고친 첫 독후감');
        await renderRouter(routes, { initialUrl: base });
        await screen.findByText('고친 첫 독후감');
        expect(headings()).toEqual(['독후감 2 | 2026. 11. 15.', '독후감 1 | 2026. 11. 1.']);
        await fireEvent.press(screen.getByRole('button', { name: /^독후감 1, 고친 첫 독후감, / }));
        // 상세는 제목 줄 "독후감 N" → 본문 → 날짜 순서다.
        expect(await screen.findByRole('header', { name: '독후감 1' })).toBeOnTheScreen();
        expect(screen.getByLabelText('2026년 11월 1일')).toHaveTextContent('2026. 11. 1.');
        await act(async () => router.push(`${base}/reports`));
        await waitFor(() => expect(headings()).toEqual(['독후감 2 | 2026. 11. 15.', '독후감 1 | 2026. 11. 1.']));
    });

    test('FR-07 S-50 독후감을 지우면 남은 것끼리 번호를 다시 매겨요', async () => {
        save(1, null, '첫 독후감', kst(2026, 10, 1, 21, 0));
        save(2, null, '둘째 독후감', kst(2026, 10, 15, 8, 0));
        const alert = jest.spyOn(Alert, 'alert');
        await renderRouter(routes, { initialUrl: `${base}/reports/${id(1)}` });
        await fireEvent.press(await screen.findByRole('button', { name: '독후감 삭제' }));
        const buttons = alert.mock.calls.at(-1)?.[2] as { text: string; onPress?: () => void }[];
        await act(async () => { buttons.find(item => item.text === '삭제')?.onPress?.(); });
        expect(await screen.findByText('둘째 독후감')).toBeOnTheScreen();
        expect(headings()).toEqual(['독후감 1 | 2026. 11. 15.']);
    });

    test('NFR-05 S-50 충돌한 독후감은 목록과 번호에서 빼요', async () => {
        save(1, null, '충돌한 독후감', kst(2026, 10, 1, 21, 0));
        save(2, null, '둘째 독후감', kst(2026, 10, 15, 8, 0));
        timed.reviews.markConflict(id(1));
        await renderRouter(routes, { initialUrl: base });
        await screen.findByText('둘째 독후감');
        expect(headings()).toEqual(['독후감 1 | 2026. 11. 15.']);
    });
});

describe('#146 S-50 감상 화면 개편', () => {
    const reportId = (n: number) => `00000000-0000-4000-8000-0000000006${String(n).padStart(2, '0')}`;
    // 시각을 1씩 늘려 저장해 먼저 쓴 독후감이 작은 번호가 되게 한다. 홀수 번호는 공개, 짝수 번호는 비공개다.
    const saveReports = async (count: number) => {
        let time = 100000;
        const timed = createRecordRepository((await prepareRecordDatabase(memory.sqlite)).db, () => time);
        for (let n = 1; n <= count; n += 1) {
            time += 1;
            timed.reviews.save({ id: reportId(n), bookId, oneLine: null, body: `독후감 본문 ${n}`, visibility: n % 2 ? 'PUBLIC' : 'PRIVATE', publishedAt: null });
        }
    };
    const rowTexts = () => screen.getAllByTestId('report-row').map(row => within(row).getByText(/^독후감 본문 \d+$/).props.children);

    test('FR-07 S-50 제목은 감상이고 맨 위에 책 제목·저자를 보여 주며 표지가 없으면 책 아이콘이에요', async () => {
        await renderRouter(routes, { initialUrl: base });
        expect(await screen.findByRole('header', { name: '감상' })).toBeOnTheScreen();
        const header = screen.getByTestId('review-book');
        expect(within(header).getByText('데미안')).toBeOnTheScreen();
        expect(within(header).getByText('헤르만 헤세')).toBeOnTheScreen();
        expect(within(header).getByTestId('liked-cover-icon', { includeHiddenElements: true })).toBeTruthy();
        expect(within(header).getByTestId('review-book-cover')).toHaveStyle({ borderRadius: radii.small, borderColor: colors.line.border, overflow: 'hidden' });
        expect(header).toHaveStyle({ flexDirection: 'row', alignItems: 'center' });
    });

    test('FR-07 S-50 표지 주소가 있으면 책 정보 줄에 표지 사진을 보여 줘요', async () => {
        repository.books.save({ id: bookId, title: '데미안', author: '헤르만 헤세', isbn: null, publisher: null,
            totalPages: 240, currentPage: 84, genre: '소설/시', status: 'READING', coverUrl: 'https://example.com/cover.jpg', sideCoverUrl: null, yes24ProductUrl: null, catalogPending: false, completedCount: 0, completedAt: null });
        await renderRouter(routes, { initialUrl: base });
        const header = await screen.findByTestId('review-book');
        expect(within(header).getByTestId('liked-cover-image', { includeHiddenElements: true })).toHaveProp('source', { uri: 'https://example.com/cover.jpg' });
    });

    test('FR-07 S-50 한줄평이 없으면 바깥 카드에 안내 문구만 있고 섹션의 + 쓰기로 한줄평 쓰기를 열어요', async () => {
        await renderRouter(routes, { initialUrl: base });
        const section = await screen.findByTestId('one-line-section');
        expect(within(section).getByText('아직 한줄평이 없어요.')).toHaveStyle({ color: colors.text.muted });
        expect(within(section).queryByTestId('one-line-card')).toBeNull();
        expect(screen.queryByText('+ 이 책을 한마디로 남겨 보세요')).toBeNull();
        expect(screen.queryByRole('button', { name: '한줄평 삭제' })).toBeNull();
        const write = within(section).getByRole('button', { name: '한줄평 쓰기' });
        // 한줄평 "+ 쓰기"도 독후감과 같은 진한 알약 버튼이다.
        expect(within(write).getByText('쓰기')).toHaveStyle({ color: colors.brand.camel });
        expect(within(write).getByText('쓰기').parent).toHaveStyle({ backgroundColor: colors.brand.espresso, borderRadius: radii.pill });
        await fireEvent.press(write);
        expect(await screen.findByLabelText('한줄평')).toHaveDisplayValue('');
        expect(screen).toHavePathname(`${base}/one-line`);
    });

    test('FR-07 S-50 한줄평이 있으면 따옴표와 함께 카드에 보여 주고 제목 옆 수정이나 카드를 누르면 한줄평 수정을 열어요', async () => {
        repository.reviews.save({ id: reportId(99), bookId, oneLine: '알을 깨고 나오는 이야기', body: null, visibility: 'PUBLIC', publishedAt: null });
        await renderRouter(routes, { initialUrl: base });
        const card = await screen.findByTestId('one-line-card');
        expect(card).toHaveProp('accessibilityRole', 'button');
        expect(card).toHaveProp('accessibilityLabel', '한줄평, 알을 깨고 나오는 이야기');
        expect(within(card).getByText('알을 깨고 나오는 이야기')).toBeOnTheScreen();
        // 제목 줄 오른쪽은 muted 연필 아이콘 + "수정"을 한 버튼으로 묶었고 사이는 spacing.xs다.
        const edit = within(screen.getByTestId('one-line-section')).getByRole('button', { name: '한줄평 수정' });
        expect(within(edit).getByText('수정')).toHaveStyle({ color: colors.text.muted });
        expect(edit).toHaveStyle({ gap: spacing.xs, minHeight: sizes.minTouch, minWidth: sizes.minTouch });
        const icon = within(edit).getByTestId('one-line-edit-icon', { includeHiddenElements: true });
        // 아이콘 글꼴 글자로 그려져 크기·색은 글자 스타일로 확인한다(설정 닉네임 연필과 같은 크기·색).
        expect(StyleSheet.flatten(icon.props.style)).toMatchObject({ color: colors.text.muted, fontSize: sizes.icon * 0.75 });
        // 공개 범위는 책 단위라 한줄평 카드에는 칩이 없고 책 정보 줄에만 있다.
        expect(within(card).queryByTestId('visibility-chip')).toBeNull();
        // 한줄평은 책마다 하나라 있으면 "+ 쓰기"를 숨긴다.
        expect(screen.queryByRole('button', { name: '한줄평 쓰기' })).toBeNull();
        await fireEvent.press(card);
        expect(await screen.findByLabelText('한줄평')).toHaveDisplayValue('알을 깨고 나오는 이야기');
        await act(async () => router.back());
        await fireEvent.press(await screen.findByRole('button', { name: '한줄평 수정' }));
        expect(await screen.findByLabelText('한줄평')).toHaveDisplayValue('알을 깨고 나오는 이야기');
    });

    test('FR-07 S-50 독후감이 0개면 안내만 보이고 행과 전체 보기가 없어요', async () => {
        await renderRouter(routes, { initialUrl: base });
        const section = await screen.findByTestId('report-section');
        expect(within(section).getByText('아직 독후감이 없어요. 책을 읽고 느낀 점을 남겨 주세요.')).toHaveStyle({ color: colors.text.muted });
        expect(screen.queryAllByTestId('report-row')).toHaveLength(0);
        expect(screen.queryByRole('button', { name: /^독후감 전체 보기/ })).toBeNull();
        expect(screen.getByRole('button', { name: '독후감 쓰기' })).toBeOnTheScreen();
    });

    test('FR-07 S-50 독후감이 3개면 모두 행으로 보이고 전체 보기는 없어요', async () => {
        await saveReports(3);
        await renderRouter(routes, { initialUrl: base });
        await screen.findByText('독후감 본문 3');
        expect(rowTexts()).toEqual(['독후감 본문 3', '독후감 본문 2', '독후감 본문 1']);
        expect(screen.queryByRole('button', { name: /^독후감 전체 보기/ })).toBeNull();
    });

    test('FR-07 S-50 독후감이 4개 이상이면 최근 3개만 행으로 보이고 전체 보기로 모든 독후감을 열어요', async () => {
        await saveReports(4);
        await renderRouter(routes, { initialUrl: base });
        await screen.findByText('독후감 본문 4');
        expect(rowTexts()).toEqual(['독후감 본문 4', '독후감 본문 3', '독후감 본문 2']);
        const rows = screen.getAllByTestId('report-row');
        // "독후감 N"(굵게) → 미리보기 1줄 → 맨 아래 날짜(작게, muted). "›" 아이콘은 없고 카드 전체가 눌린다.
        const parts = within(rows[0]).getAllByText(/./).map(node => [node.props.children].flat().join(''));
        expect(parts).toEqual(['독후감 4', '독후감 본문 4', '1970. 1. 1.']);
        expect(within(rows[0]).getByText('독후감 4')).toHaveStyle({ fontFamily: fontFamilies.bold });
        expect(within(rows[0]).getByText('독후감 본문 4')).toHaveStyle({ fontFamily: fontFamilies.regular });
        expect(within(rows[0]).getByText('1970. 1. 1.')).toHaveStyle({ color: colors.text.muted });
        expect(within(rows[0]).queryByTestId('report-row-chevron', { includeHiddenElements: true })).toBeNull();
        rows.forEach(row => expect(within(row).queryByTestId('visibility-chip')).toBeNull());
        expect(within(rows[0]).getByText('독후감 본문 4')).toHaveProp('numberOfLines', 1);
        // 수정·삭제는 목록 행이 아니라 독후감 상세에 있다.
        expect(screen.queryByRole('button', { name: '독후감 수정' })).toBeNull();
        expect(screen.queryByRole('button', { name: '독후감 삭제' })).toBeNull();

        expect(screen.getByText('전체 보기 (4)')).toBeOnTheScreen();
        await fireEvent.press(screen.getByRole('button', { name: '독후감 전체 보기, 4개' }));
        expect(screen).toHavePathname(`${base}/reports`);
        await waitFor(() => expect(rowTexts()).toEqual(['독후감 본문 4', '독후감 본문 3', '독후감 본문 2', '독후감 본문 1']));
        // 전체 목록 행도 같은 순서다.
        expect(within(screen.getAllByTestId('report-row')[0]).getAllByText(/./).map(node => [node.props.children].flat().join('')))
            .toEqual(['독후감 4', '독후감 본문 4', '1970. 1. 1.']);
        // 전체 목록도 감상 화면처럼 행마다 테두리 있는 흰 카드이고 카드 사이를 띄운다.
        screen.getAllByTestId('report-row').forEach(row =>
            expect(row).toHaveStyle({ backgroundColor: colors.surface.card, borderColor: colors.brand.sand, padding: spacing.md }));
        expect(screen.getByTestId('report-list')).toHaveProp('contentContainerStyle', expect.objectContaining({ gap: spacing.sm }));
    });

    test('FR-07 S-50 독후감 전체 목록은 기기에서 20개씩 나눠 보여 주고 아래로 스크롤하면 나머지를 이어 보여 줘요', async () => {
        await saveReports(25);
        await renderRouter(routes, { initialUrl: `${base}/reports` });
        await screen.findByText('독후감 본문 25');
        expect(screen.getAllByTestId('report-row')).toHaveLength(20);
        const list = screen.getByTestId('report-list');
        await fireEvent(list, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } } });
        await fireEvent(list, 'contentSizeChange', 400, 4000);
        await fireEvent.scroll(list, { nativeEvent: { contentOffset: { x: 0, y: 3200 }, contentSize: { width: 400, height: 4000 },
            layoutMeasurement: { width: 400, height: 800 } } });
        await waitFor(() => expect(screen.getAllByTestId('report-row')).toHaveLength(25));
        expect(screen.getByText('독후감 본문 1')).toBeOnTheScreen();
    });

    test('FR-07 S-50 독후감 행을 누르면 전체 글과 수정·삭제가 있는 독후감 상세로 이동해요', async () => {
        const long = '가'.repeat(300);
        repository.reviews.save({ id: reportId(1), bookId, oneLine: null, body: long, visibility: 'PRIVATE', publishedAt: null });
        await renderRouter(routes, { initialUrl: base });
        await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^독후감 1, ${long}, 1970년 1월 1일$`) }));
        expect(screen).toHavePathname(`${base}/reports/${reportId(1)}`);
        expect(await screen.findByRole('header', { name: '독후감 1' })).toBeOnTheScreen();
        expect(screen.getByText(long)).not.toHaveProp('numberOfLines');
        // 공개 칩은 책 정보 줄에 한 번만 있다.
        expect(screen.getAllByTestId('visibility-chip')).toHaveLength(1);
        expect(within(screen.getByTestId('review-book')).getByText('비공개')).toBeOnTheScreen();
        expect(screen.getByRole('button', { name: '독후감 수정' })).toBeOnTheScreen();
        // 책 정보 줄은 감상 화면과 같고, 수정(연필)·삭제(휴지통)는 제목 줄 오른쪽 아이콘이다. 아래쪽 "삭제" 글자 버튼은 없다.
        expect(within(screen.getByTestId('review-book')).getByText('데미안')).toBeOnTheScreen();
        const header = screen.getByTestId('screen-header');
        expect(within(header).getByRole('button', { name: '독후감 수정' })).toBeOnTheScreen();
        expect(within(header).getByRole('button', { name: '독후감 삭제' })).toBeOnTheScreen();
        expect(screen.queryByText('삭제')).toBeNull();
        // 날짜가 본문(노트 종이) 위에 있고, 본문은 노트 종이 안에 있다.
        expect(within(screen.getByTestId('note-paper')).getByText(long)).toBeOnTheScreen();
        await fireEvent.press(screen.getByRole('button', { name: '뒤로 가기' }));
        expect(screen).toHavePathname(base);
    });

    test('FR-07 S-50 저장된 좋아하는 문장은 지우지 않고 감상 화면에 문장 섹션을 보여 주지 않아요', async () => {
        repository.quotes.save({ id: reportId(98), bookId, text: '남아 있는 문장', page: 10, memo: null });
        await renderRouter(routes, { initialUrl: base });
        await screen.findByText('아직 한줄평이 없어요.');
        expect(screen.queryByText('좋아하는 문장')).toBeNull();
        expect(screen.queryByText('남아 있는 문장')).toBeNull();
        expect(repository.quotes.list({ bookId })).toEqual([expect.objectContaining({ text: '남아 있는 문장', deleted: false })]);
    });
});

describe('#146 FR-08 S-50 공개 칩은 책 정보 줄에 한 번만', () => {
    const save = (n: number, oneLine: string | null, body: string | null, visibility: 'PRIVATE' | 'PUBLIC') =>
        repository.reviews.save({ id: `00000000-0000-4000-8000-0000000007${n}0`, bookId, oneLine, body, visibility, publishedAt: null });
    const chip = () => within(screen.getByTestId('review-book')).getByTestId('visibility-chip');

    test('감상이 모두 공개면 제목 옆에 공개 칩 하나만 보이고 한줄평·독후감 행에는 칩이 없어요', async () => {
        save(1, '공개 한줄평', null, 'PUBLIC');
        save(2, null, '공개 독후감 1', 'PUBLIC');
        save(3, null, '공개 독후감 2', 'PUBLIC');
        await renderRouter(routes, { initialUrl: base });
        await screen.findByText('공개 독후감 2');
        await waitFor(() => expect(chip()).toHaveTextContent('공개'));
        expect(chip()).toHaveStyle({ alignSelf: 'flex-start' });
        // 칩은 제목 옆이 아니라 저자 아래 줄에 있고, 제목은 굵게다.
        const texts = within(screen.getByTestId('review-book')).getAllByText(/./).map(node => [node.props.children].flat().join('').trim());
        expect(texts).toEqual(['데미안', '헤르만 헤세', '공개']);
        expect(within(screen.getByTestId('review-book')).getByText('데미안')).toHaveStyle({ fontFamily: fontFamilies.bold });
        expect(chip()).toHaveProp('accessibilityLabel', '감상 공개');
        expect(screen.getAllByTestId('visibility-chip')).toHaveLength(1);
    });

    test('감상이 없으면 책 상세에서 고른 책별 값을 따라요', async () => {
        jest.mocked(tokenStorage.getSession).mockResolvedValue({ accessToken: 'token', expiresAt: '2099-01-01T00:00:00Z', userId: 'chip' });
        reviewPreferences.save('chip', 'PRIVATE');
        bookVisibilityPreferences.save('chip', bookId, 'PUBLIC');
        await renderRouter(routes, { initialUrl: base });
        await waitFor(() => expect(chip()).toHaveTextContent('공개'));
    });

    test('책 상세 스위치처럼 감상이 있으면 기기의 책별 값보다 감상들의 공개 범위를 따라요', async () => {
        jest.mocked(tokenStorage.getSession).mockResolvedValue({ accessToken: 'token', expiresAt: '2099-01-01T00:00:00Z', userId: 'chip2' });
        bookVisibilityPreferences.save('chip2', bookId, 'PUBLIC');
        save(1, '비공개 한줄평', null, 'PRIVATE');
        await renderRouter(routes, { initialUrl: base });
        await waitFor(() => expect(chip()).toHaveTextContent('비공개'));
    });

    test('공개 범위가 섞인 책은 책 상세 스위치와 같은 기존 규칙대로 비공개로 보여요', async () => {
        save(1, '공개 한줄평', null, 'PUBLIC');
        save(2, null, '비공개 독후감', 'PRIVATE');
        await renderRouter(routes, { initialUrl: base });
        await waitFor(() => expect(chip()).toHaveTextContent('비공개'));
    });

    test('독후감 상세에도 책 정보 줄의 칩 하나만 있어요', async () => {
        save(1, null, '공개 독후감', 'PUBLIC');
        await renderRouter(routes, { initialUrl: `${base}/reports/00000000-0000-4000-8000-000000000710` });
        await screen.findByText('공개 독후감');
        await waitFor(() => expect(chip()).toHaveTextContent('공개'));
        expect(screen.getAllByTestId('visibility-chip')).toHaveLength(1);
    });
});

describe('#146 S-50 한줄평·독후감 섹션 카드', () => {
    test('FR-07 S-50 바깥 카드 없이 굵은 섹션 제목을 두고 독후감 제목 옆에 개수, 오른쪽에 + 쓰기 주 버튼이 있어요', async () => {
        repository.reviews.save({ id: '00000000-0000-4000-8000-000000000801', bookId, oneLine: null, body: '독후감 하나', visibility: 'PRIVATE', publishedAt: null });
        repository.reviews.save({ id: '00000000-0000-4000-8000-000000000803', bookId, oneLine: null, body: '독후감 둘', visibility: 'PRIVATE', publishedAt: null });
        await renderRouter(routes, { initialUrl: base });
        await screen.findByText('독후감 둘');
        // 두 섹션 모두 섹션 자체에는 테두리가 없어 제목 줄이 같은 자리·간격에 놓인다. 독후감은 카드들만 얇은 border 색 테두리로 감싼다(안쪽 패딩 spacing.md).
        for (const testID of ['one-line-section', 'report-section']) {
            expect(screen.getByTestId(testID)).not.toHaveStyle({ borderWidth: 1 });
            expect(screen.getByTestId(testID)).toHaveStyle({ gap: spacing.sm });
        }
        const group = within(screen.getByTestId('report-section')).getByTestId('report-group');
        expect(group).toHaveStyle({ borderWidth: 1, borderColor: colors.line.border, borderRadius: radii.card, padding: spacing.md });
        expect(group).not.toHaveStyle({ backgroundColor: colors.surface.sandSoft });
        expect(within(group).queryByRole('header')).toBeNull();
        expect(within(group).queryByRole('button', { name: '독후감 쓰기' })).toBeNull();
        // 카드 각각의 테두리는 바깥 테두리보다 한 단계 진한 sand다.
        within(group).getAllByTestId('report-row').forEach(row => expect(row).toHaveStyle({ borderColor: colors.brand.sand }));
        for (const testID of ['one-line-section', 'report-section']) {
            const section = screen.getByTestId(testID);
            expect(section).not.toHaveStyle({ backgroundColor: colors.surface.sandSoft });
            expect(within(section).getByRole('header')).toHaveStyle({ fontFamily: fontFamilies.bold });
            // 제목 줄은 action 유무와 상관없이 같은 높이이고 세로 가운데다.
            expect(within(section).getByRole('header').parent?.parent).toHaveStyle({ minHeight: sizes.minTouch, alignItems: 'center', alignContent: 'center' });
        }
        const reports = screen.getByTestId('report-section');
        expect(within(reports).getByRole('header', { name: '독후감 2개' })).toHaveTextContent('독후감');
        expect(within(reports).getByText('2')).toHaveStyle({ color: colors.text.muted });
        const write = within(reports).getByRole('button', { name: '독후감 쓰기' });
        expect(write).toHaveStyle({ minHeight: sizes.minTouch, minWidth: sizes.minTouch });
        expect(within(write).getByText('쓰기').parent).toHaveStyle({ backgroundColor: colors.brand.espresso, borderRadius: radii.pill });
        expect(within(write).getByText('쓰기')).toHaveStyle({ color: colors.brand.camel });
        // 독후감 행은 행마다 테두리 있는 흰 카드이고 카드 사이를 띄운다.
        within(reports).getAllByTestId('report-row').forEach(row =>
            expect(row).toHaveStyle({ backgroundColor: colors.surface.card, borderWidth: StyleSheet.hairlineWidth, padding: spacing.md }));
        expect(within(reports).getByTestId('report-group')).toHaveStyle({ gap: spacing.sm });
        expect(within(screen.getByTestId('one-line-section')).getByRole('button', { name: '한줄평 쓰기' })).toHaveStyle({ minHeight: sizes.minTouch, minWidth: sizes.minTouch });
    });

    test('FR-07 S-50 한줄평 카드는 sandSoft 바탕에 camel 왼쪽 줄과 큰 따옴표, medium 문장이에요', async () => {
        repository.reviews.save({ id: '00000000-0000-4000-8000-000000000802', bookId, oneLine: '한줄평 문장', body: null, visibility: 'PRIVATE', publishedAt: null });
        await renderRouter(routes, { initialUrl: base });
        const card = await screen.findByTestId('one-line-card');
        expect(screen.queryByRole('button', { name: '한줄평 쓰기' })).toBeNull();
        expect(card).toHaveStyle({ backgroundColor: colors.surface.sandSoft, borderLeftWidth: spacing.xs, borderLeftColor: colors.brand.camel });
        expect(within(card).getByText('\u201C')).toHaveStyle({ color: colors.brand.camel });
        expect(within(card).getByText('한줄평 문장')).toHaveStyle({ fontFamily: fontFamilies.medium, fontSize: typography.body.fontSize });
    });

    test('FR-07 S-50 독후감이 4개 이상이면 테두리 안 마지막 카드 아래 가운데에 글자 크기만큼의 "전체 보기 (N)" 알약이 있어요', async () => {
        for (let n = 1; n <= 4; n += 1) {
            repository.reviews.save({ id: `00000000-0000-4000-8000-00000000081${n}`, bookId, oneLine: null, body: `독후감 ${n}`, visibility: 'PRIVATE', publishedAt: null });
        }
        await renderRouter(routes, { initialUrl: base });
        const section = await screen.findByTestId('report-section');
        await waitFor(() => expect(within(section).getAllByTestId('report-row')).toHaveLength(3));
        const buttons = within(section).getAllByRole('button').map(node => node.props.accessibilityLabel);
        expect(buttons.at(-1)).toBe('독후감 전체 보기, 4개');
        const group = within(section).getByTestId('report-group');
        const seeAll = within(group).getByTestId('report-see-all');
        // 누르는 영역은 44dp 이상, 가운데 정렬이고 폭을 꽉 채우지 않는다.
        expect(seeAll).toHaveStyle({ alignSelf: 'center', minHeight: sizes.minTouch, minWidth: sizes.minTouch });
        const pill = within(seeAll).getByTestId('report-see-all-pill');
        expect(pill).toHaveStyle({ borderRadius: radii.pill, paddingHorizontal: spacing.md, borderWidth: StyleSheet.hairlineWidth,
            backgroundColor: colors.surface.sandSoft, borderColor: colors.brand.sand });
        expect(within(pill).getByText('전체 보기 (4)')).toHaveStyle({ color: colors.brand.espresso, fontFamily: fontFamilies.medium });
        expect(within(pill).getByText('전체 보기 (4)')).toBeOnTheScreen();
        // 전체 목록 화면에는 이 버튼이 없다.
        await fireEvent.press(seeAll);
        expect(await screen.findByTestId('report-list')).toBeOnTheScreen();
        expect(screen.queryByTestId('report-see-all')).toBeNull();
        expect(screen.queryByText(/^전체 보기/)).toBeNull();
    });

    test('NFR-05 S-50 한줄평 충돌만 남은 책은 섹션의 + 쓰기를 막고 이유를 보여 줘요', async () => {
        repository.reviews.save({ id: '00000000-0000-4000-8000-000000000821', bookId, oneLine: '충돌한 한줄평', body: null, visibility: 'PRIVATE', publishedAt: null });
        repository.reviews.markConflict('00000000-0000-4000-8000-000000000821');
        await renderRouter(routes, { initialUrl: base });
        const section = await screen.findByTestId('one-line-section');
        expect(within(section).getByRole('button', { name: '한줄평 쓰기' })).toBeDisabled();
        expect(within(section).getByText('동기화 충돌을 먼저 해결하면 한줄평을 쓸 수 있어요.')).toBeOnTheScreen();
    });
});

describe('#146 S-50 쓰기 버튼·개수·제목 줄', () => {
    const styleOf = (node: ReturnType<typeof screen.getByTestId>) => StyleSheet.flatten(
        typeof node.props.style === 'function' ? node.props.style({ pressed: false }) : node.props.style);
    const pillOf = (button: ReturnType<typeof screen.getByTestId>) => {
        const text = within(button).getByText('쓰기');
        return { text: StyleSheet.flatten(text.props.style), pill: StyleSheet.flatten(text.parent?.props.style) };
    };

    test('FR-07 S-50 한줄평과 독후감의 + 쓰기는 같은 크기·글자·색의 알약 버튼이에요', async () => {
        await renderRouter(routes, { initialUrl: base });
        const oneLine = await screen.findByTestId('one-line-write');
        const report = screen.getByTestId('report-write');
        expect(styleOf(oneLine)).toEqual(styleOf(report));
        expect(pillOf(oneLine)).toEqual(pillOf(report));
        expect(styleOf(oneLine)).toMatchObject({ minHeight: sizes.minTouch, minWidth: sizes.minTouch });
    });

    test('FR-07 S-50 독후감이 0개면 개수를 숨기고 1개 이상이면 제목 옆에 개수를 보여 줘요', async () => {
        await renderRouter(routes, { initialUrl: base });
        const section = await screen.findByTestId('report-section');
        expect(within(section).getByRole('header', { name: '독후감' })).toBeOnTheScreen();
        expect(within(section).queryByText('0')).toBeNull();
        await act(async () => { repository.reviews.save({ id: '00000000-0000-4000-8000-000000000901', bookId, oneLine: null, body: '첫 독후감', visibility: 'PRIVATE', publishedAt: null }); });
        expect(await within(section).findByRole('header', { name: '독후감 1개' })).toBeOnTheScreen();
        expect(within(section).getByText('1')).toHaveStyle({ color: colors.text.muted });
    });

    test.each([
        ['한줄평·독후감 모두 없음', false],
        ['한줄평 있음(연필 아이콘)', true],
    ] as const)('FR-07 S-50 %s일 때도 두 섹션 제목 줄 높이와 아래 간격이 같아요', async (_name, withOneLine) => {
        if (withOneLine) repository.reviews.save({ id: '00000000-0000-4000-8000-000000000902', bookId, oneLine: '한줄평', body: null, visibility: 'PRIVATE', publishedAt: null });
        await renderRouter(routes, { initialUrl: base });
        const sections = await Promise.all(['one-line-section', 'report-section'].map(testID => screen.findByTestId(testID)));
        const headers = sections.map(section => within(section).getByRole('header').parent?.parent as ReturnType<typeof screen.getByTestId>);
        expect(styleOf(headers[0])).toEqual(styleOf(headers[1]));
        expect(styleOf(headers[0])).toMatchObject({ minHeight: sizes.minTouch, alignItems: 'center', alignContent: 'center' });
        expect(styleOf(sections[0])).toEqual(styleOf(sections[1]));
        // 버튼은 제목 줄보다 높지 않아 줄 높이를 바꾸지 않는다(알약·연필 + "수정" 모두 44dp 칸).
        const action = withOneLine ? screen.getByTestId('one-line-edit') : screen.getByTestId('one-line-write');
        expect(styleOf(action).minHeight).toBe(sizes.minTouch);
    });
});

describe('#146 S-51 S-53 쓰기·수정 화면의 책 정보 줄', () => {
    const reportId = '00000000-0000-4000-8000-000000000951';
    test.each([
        ['한줄평 쓰기', 'one-line', '한줄평'],
        ['독후감 쓰기', 'report', '독후감'],
        ['한줄평 수정', 'one-line', '한줄평'],
        ['독후감 수정', `report?reviewId=${reportId}`, '독후감'],
    ] as const)('FR-07 %s 화면은 제목 줄 아래·입력칸 위에 표지·제목·저자 줄을 두고 공개 칩은 두지 않아요', async (title, route, label) => {
        if (title === '한줄평 수정') repository.reviews.save({ id: reportId, bookId, oneLine: '기존 한줄평', body: null, visibility: 'PUBLIC', publishedAt: null });
        if (title === '독후감 수정') repository.reviews.save({ id: reportId, bookId, oneLine: null, body: '기존 독후감', visibility: 'PUBLIC', publishedAt: null });
        await renderRouter(routes, { initialUrl: `${base}/${route}` });
        const input = await screen.findByLabelText(label);
        expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
        const header = screen.getByTestId('review-book');
        expect(within(header).getByText('데미안')).toBeOnTheScreen();
        expect(within(header).getByText('헤르만 헤세')).toBeOnTheScreen();
        expect(within(header).getByTestId('liked-cover-icon', { includeHiddenElements: true })).toBeTruthy();
        expect(within(header).queryByTestId('visibility-chip')).toBeNull();
        // 책 제목은 책 정보 줄에만 한 번 있고, 공개 범위는 기존 안내 문구가 알린다.
        expect(screen.getAllByText('데미안')).toHaveLength(1);
        const visibility = title.endsWith('수정') ? '공개' : '비공개';
        expect(screen.getByText(new RegExp(`^${visibility}로 저장돼요 · 책 상세에서 바꿀 수 있어요$`))).toBeOnTheScreen();
        // 책 정보 줄이 입력칸보다 앞에 있다(렌더 트리를 앞에서부터 훑은 순서).
        const order: string[] = [];
        const walk = (node: ReturnType<typeof screen.toJSON>): void => {
            if (!node || typeof node === 'string') return;
            if (Array.isArray(node)) { node.forEach(walk); return; }
            if (node.props.testID === 'review-book') order.push('book');
            if (node.type === 'TextInput' && node.props.accessibilityLabel === label) order.push('input');
            node.children?.forEach(child => walk(child as ReturnType<typeof screen.toJSON>));
        };
        walk(screen.toJSON());
        expect(order).toEqual(['book', 'input']);
        expect(input).toBeOnTheScreen();
    });
});

describe('#146 S-50 S-51 S-53 노트 종이와 쓰기·수정 화면 정리', () => {
    const reportId = '00000000-0000-4000-8000-000000000961';
    const layout = (node: ReturnType<typeof screen.getByTestId>, height: number) =>
        fireEvent(node, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height } } });

    test('FR-07 S-50 독후감 상세 본문은 줄 노트 한 장 + 뒤 종이 한 장이고 세로선 없이 높이를 재면 가로줄을 그려요', async () => {
        repository.reviews.save({ id: reportId, bookId, oneLine: null, body: '노트에 쓴 독후감', visibility: 'PRIVATE', publishedAt: null });
        await renderRouter(routes, { initialUrl: `${base}/reports/${reportId}` });
        const paper = await screen.findByTestId('note-paper');
        expect(within(paper).getByText('노트에 쓴 독후감')).toBeOnTheScreen();
        expect(within(paper).getAllByTestId('note-sheet', { includeHiddenElements: true })).toHaveLength(1);
        expect(within(paper).queryByTestId('note-margin', { includeHiddenElements: true })).toBeNull();
        expect(within(paper).getByTestId('note-paper-page')).toHaveStyle({ minHeight: noteMinHeight });
        await layout(within(paper).getByTestId('note-paper-page'), 400);
        expect(within(paper).queryAllByTestId('note-line', { includeHiddenElements: true }).length).toBeGreaterThan(0);
    });

    test('FR-07 S-53 독후감 쓰기는 설명·라벨 없이 노트 입력칸(placeholder·글자 수)과 아이콘 공개 안내, 아래 고정 저장 버튼이에요', async () => {
        await renderRouter(routes, { initialUrl: `${base}/report` });
        const input = await screen.findByLabelText('독후감');
        expect(input).toHaveProp('placeholder', '이 책을 읽고 어떤 생각이 들었나요?');
        expect(screen.queryByText('독후감은 쓸 때마다 새로 쌓여요.')).toBeNull();
        expect(screen.queryByText('독후감')).toBeNull();
        const field = screen.getByTestId('note-field');
        expect(within(field).getAllByTestId('note-sheet', { includeHiddenElements: true })).toHaveLength(1);
        expect(within(field).getByTestId('note-field-page')).toHaveStyle({ minHeight: noteMinHeight });
        expect(within(field).getByText('0 / 5,000자')).toHaveStyle({ color: colors.text.muted });
        // iOS 여러 줄 입력칸은 줄과 글자가 어긋날 수 있어 가로줄을 빼고, Android는 그린다.
        await layout(within(field).getByTestId('note-field-page'), 400);
        expect(within(field).queryAllByTestId('note-line', { includeHiddenElements: true }).length > 0).toBe(Platform.OS !== 'ios');
        expect(screen.getByText('비공개로 저장돼요 · 책 상세에서 바꿀 수 있어요')).toBeOnTheScreen();
        expect(screen.getByTestId('visibility-notice-icon', { includeHiddenElements: true })).toBeTruthy();
        const footer = screen.getByTestId('screen-footer');
        expect(within(footer).getByRole('button', { name: '독후감 저장' })).toBeDisabled();
        await fireEvent.changeText(input, '가'.repeat(5001));
        expect(within(field).getByText('5001 / 5,000자')).toHaveStyle({ color: colors.state.error });
        await fireEvent.press(within(footer).getByRole('button', { name: '독후감 저장' }));
        expect(screen.getByRole('alert')).toHaveTextContent('독후감은 5,000자 이내로 입력해 주세요.');
    });

    test('FR-07 S-51 한줄평 쓰기는 라벨 없이 흰 입력칸(placeholder·글자 수)이고 새로 쓸 때는 휴지통이 없어요', async () => {
        await renderRouter(routes, { initialUrl: `${base}/one-line` });
        const input = await screen.findByLabelText('한줄평');
        expect(input).toHaveProp('placeholder', '이 책을 한마디로 남겨 보세요');
        expect(screen.queryByText('한줄평은 책마다 하나예요. 고치면 기존 한줄평이 바뀌어요.')).toBeNull();
        expect(screen.queryByText('한줄평')).toBeNull();
        const field = screen.getByTestId('one-line-field');
        expect(field).toHaveStyle({ backgroundColor: colors.surface.card, borderColor: colors.brand.sand, padding: spacing.md });
        expect(within(field).getByText('0 / 100자')).toBeOnTheScreen();
        expect(screen.queryByRole('button', { name: '한줄평 삭제' })).toBeNull();
        expect(within(screen.getByTestId('screen-footer')).getByRole('button', { name: '한줄평 저장' })).toBeDisabled();
    });

    test('FR-08 S-51 공개 책의 한줄평 수정은 지구 아이콘 공개 안내와 제목 줄 휴지통이 있어요', async () => {
        repository.reviews.save({ id: reportId, bookId, oneLine: '공개 한줄평', body: null, visibility: 'PUBLIC', publishedAt: null });
        await renderRouter(routes, { initialUrl: `${base}/one-line` });
        expect(await screen.findByText('공개로 저장돼요 · 책 상세에서 바꿀 수 있어요')).toBeOnTheScreen();
        expect(within(screen.getByTestId('screen-header')).getByRole('button', { name: '한줄평 삭제' })).toBeOnTheScreen();
        expect(screen.queryByText('삭제')).toBeNull();
    });
});
