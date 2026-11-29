import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { Screen, StateView } from '../components';
import { numberedBookReports, reportHeading } from '../domain/reviewRules';
import { CardActions, confirmDelete } from './CardActions';
import { removeReviewKeepingVisibility } from './removeReview';
import { VisibilityChip } from './ReportRow';
import { useReviewRecords } from './useReviewRecords';
import { reviewStyles as styles } from './styles';

/** #146 S-50 하위 화면은 들어온 곳(감상·독후감 전체 목록)으로 돌아가고, 바로 열렸으면 감상 화면으로 간다. */
export function backToReviews(bookId: string) {
    if (router.canGoBack()) router.back();
    else router.dismissTo({ pathname: '/book/[id]/review', params: { id: bookId } });
}

/**
 * #146 S-50 하위 독후감 상세 · FR-07, FR-08: 독후감 전체 글과 수정·삭제.
 * 수정은 S-53을 그대로 쓰고, 삭제는 확인 뒤 tombstone으로 남겨 동기화한 다음 들어온 곳으로 돌아간다.
 * 충돌했거나 지워진 독후감은 찾을 수 없다고 안내한다(충돌 해결은 감상 화면의 충돌 카드에서 한다).
 */
export function ReportDetailScreen() {
    const { id, reviewId } = useLocalSearchParams<{ id: string; reviewId: string }>();
    const { records, retry } = useReviewRecords(id);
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
    const heading = reportHeading(number, report.createdAt);
    const remove = () => confirmDelete(() => {
        try { removeReviewKeepingVisibility(records.repository, id, () => records.repository.reviews.deleteReport(report.id)); }
        catch { setDeleteError(true); return; }
        back();
    });
    return <Screen title="독후감" back={back}>
        {records.book && <Text style={styles.meta}>{records.book.title}</Text>}
        <View style={styles.rowTop}>
            <Text accessibilityLabel={heading.label} style={styles.label}>{heading.text}</Text>
            <VisibilityChip visibility={report.visibility} />
        </View>
        <Text selectable style={styles.body}>{report.body}</Text>
        {report.syncPending && <Text style={styles.meta}>기기에 저장됨 · 동기화 대기</Text>}
        {deleteError && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
            삭제하지 못했어요. 동기화 충돌이 있는지 확인하고 다시 시도해 주세요.
        </Text>}
        {/* 삭제된 책의 독후감은 읽기만 한다. */}
        {records.book && <CardActions subject="독후감"
            onEdit={() => router.push({ pathname: '/book/[id]/review/report', params: { id, reviewId: report.id } })} onDelete={remove} />}
    </Screen>;
}
