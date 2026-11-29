import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { Screen, StateView } from '../components';
import { numberedBookReports, reportDate } from '../domain/reviewRules';
import { BookHeader, useBookVisibility } from './BookHeader';
import { confirmDelete } from './CardActions';
import { NotePaper } from './NotePaper';
import { removeReviewKeepingVisibility } from './removeReview';
import { IconAction } from './ReportRow';
import { useReviewRecords } from './useReviewRecords';
import { noteLineHeight, reviewStyles as styles } from './styles';

/** #146 S-50 하위 화면은 들어온 곳(감상·독후감 전체 목록)으로 돌아가고, 바로 열렸으면 감상 화면으로 간다. */
export function backToReviews(bookId: string) {
    if (router.canGoBack()) router.back();
    else router.dismissTo({ pathname: '/book/[id]/review', params: { id: bookId } });
}

/**
 * #146 S-50 하위 독후감 상세 · FR-07, FR-08: 제목 줄 "독후감 N", 감상 화면과 같은 책 정보 줄(공개 칩 포함), 처음 쓴 날짜(작게 muted), 노트 종이(NotePaper) 안의 전체 글 순서다.
 * 제목 줄 오른쪽 연필은 S-53을 열고, 휴지통은 확인 뒤 tombstone으로 남겨 동기화한 다음 들어온 곳으로 돌아간다.
 * 충돌했거나 지워진 독후감은 찾을 수 없다고 안내한다(충돌 해결은 감상 화면의 충돌 카드에서 한다).
 */
export function ReportDetailScreen() {
    const { id, reviewId } = useLocalSearchParams<{ id: string; reviewId: string }>();
    const { records, retry } = useReviewRecords(id);
    // #146 FR-08: 공개 범위는 책 단위라 책 정보 줄에만 보인다.
    const visibility = useBookVisibility(id, records.kind === 'ready' ? records.reviews : undefined);
    const [deleteError, setDeleteError] = useState(false);
    const back = () => backToReviews(id);
    if (records.kind !== 'ready') {
        return <Screen title="독후감" back={back}><StateView kind={records.kind} onRetry={records.kind === 'error' ? retry : undefined} /></Screen>;
    }
    const found = numberedBookReports(records.reviews.filter(review => !review.conflict)).find(({ report }) => report.id === reviewId);
    if (!found) {
        return <Screen title="독후감" back={back}>
            <StateView kind="empty" message="독후감을 찾을 수 없어요. 삭제됐거나 동기화 충돌 중인지 감상 화면에서 확인해 주세요." />
        </Screen>;
    }
    const { report, number } = found;
    // #95: 번호는 쓴 순서(가장 오래된 것이 1)이고 화면에서 계산하므로 지우면 남은 것끼리 다시 매긴다. 제목 줄에 "독후감 N"으로 보인다.
    const date = reportDate(report.createdAt);
    const remove = () => confirmDelete(() => {
        try { removeReviewKeepingVisibility(records.repository, id, () => records.repository.reviews.deleteReport(report.id)); }
        catch { setDeleteError(true); return; }
        back();
    });
    // #146 제목 줄 오른쪽에 연필(수정)·휴지통(삭제) 아이콘. 삭제된 책의 독후감은 읽기만 한다.
    const actions = records.book ? <View style={styles.iconActions}>
        <IconAction testID="report-edit" icon="pencil-outline" label="독후감 수정"
            onPress={() => router.push({ pathname: '/book/[id]/review/report', params: { id, reviewId: report.id } })} />
        <IconAction testID="report-delete" icon="trash-can-outline" label="독후감 삭제" onPress={remove} />
    </View> : undefined;
    return <Screen title={`독후감 ${number}`} back={back} action={actions}>
        <BookHeader title={records.book?.title ?? '삭제된 책'} author={records.book?.author} coverUrl={records.book?.coverUrl} visibility={visibility} />
        <Text accessibilityLabel={date.label} style={styles.meta}>{date.text}</Text>
        {/* #146 본문은 노트 종이처럼(최소 높이 약 160). */}
        <NotePaper minHeight={noteLineHeight * 5}>
            <Text selectable style={styles.noteText}>{report.body}</Text>
        </NotePaper>
        {report.syncPending && <Text style={styles.meta}>기기에 저장됨 · 동기화 대기</Text>}
        {deleteError && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
            삭제하지 못했어요. 동기화 충돌이 있는지 확인하고 다시 시도해 주세요.
        </Text>}
    </Screen>;
}
