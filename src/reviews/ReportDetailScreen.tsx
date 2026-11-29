import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';
import { Card, Screen, StateView } from '../components';
import { numberedBookReports, reportDate } from '../domain/reviewRules';
import { BookHeader, useBookVisibility } from './BookHeader';
import { confirmDelete, DeleteTextButton } from './CardActions';
import { removeReviewKeepingVisibility } from './removeReview';
import { HeaderAction } from './ReportRow';
import { useReviewRecords } from './useReviewRecords';
import { reviewStyles as styles } from './styles';

/** #146 S-50 하위 화면은 들어온 곳(감상·독후감 전체 목록)으로 돌아가고, 바로 열렸으면 감상 화면으로 간다. */
export function backToReviews(bookId: string) {
    if (router.canGoBack()) router.back();
    else router.dismissTo({ pathname: '/book/[id]/review', params: { id: bookId } });
}

/**
 * #146 S-50 하위 독후감 상세 · FR-07, FR-08: 제목 줄 "독후감 N", 감상 화면과 같은 책 정보 줄(공개 칩 포함), Card 안의 전체 글, 처음 쓴 날짜 순서다.
 * "수정"은 제목 줄 오른쪽에서 S-53을 열고, "삭제"는 맨 아래 글자 버튼에서 확인 뒤 tombstone으로 남겨 동기화한 다음 들어온 곳으로 돌아간다.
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
    // 삭제된 책의 독후감은 읽기만 한다.
    const edit = records.book ? <HeaderAction label="독후감 수정" text="수정"
        onPress={() => router.push({ pathname: '/book/[id]/review/report', params: { id, reviewId: report.id } })} /> : undefined;
    return <Screen title={`독후감 ${number}`} back={back} action={edit}>
        <BookHeader title={records.book?.title ?? '삭제된 책'} author={records.book?.author} coverUrl={records.book?.coverUrl} visibility={visibility} />
        <Card>
            <Text selectable style={styles.reportBody}>{report.body}</Text>
        </Card>
        <Text accessibilityLabel={date.label} style={styles.meta}>{date.text}</Text>
        {report.syncPending && <Text style={styles.meta}>기기에 저장됨 · 동기화 대기</Text>}
        {deleteError && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
            삭제하지 못했어요. 동기화 충돌이 있는지 확인하고 다시 시도해 주세요.
        </Text>}
        {records.book && <DeleteTextButton label="독후감 삭제" onPress={remove} />}
    </Screen>;
}
