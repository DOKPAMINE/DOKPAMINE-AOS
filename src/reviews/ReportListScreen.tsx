import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { FlatList } from 'react-native';
import { Screen, StateView } from '../components';
import { numberedBookReports, REPORT_PAGE_SIZE, reportPage } from '../domain/reviewRules';
import { backToReviews } from './ReportDetailScreen';
import { ReportRow } from './ReportRow';
import { useReviewRecords } from './useReviewRecords';
import { reviewStyles as styles } from './styles';

/**
 * #146 S-50 하위 독후감 전체 목록 · FR-07: 그 책의 독후감을 최신 작성 순으로 모두 보여 주고, 행을 누르면 독후감 상세를 연다.
 * 독후감은 기기 DB에만 있어 서버 페이지가 없으므로, 기기에서 20개씩 나눠 보여 주고 아래로 스크롤하면 다음 20개를 붙인다.
 */
export function ReportListScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { records, retry } = useReviewRecords(id);
    const [pages, setPages] = useState(1);
    const back = () => backToReviews(id);
    if (records.kind !== 'ready') {
        return <Screen title="독후감" back={back}><StateView kind={records.kind} onRetry={records.kind === 'error' ? retry : undefined} /></Screen>;
    }
    const page = reportPage(numberedBookReports(records.reviews.filter(review => !review.conflict)), pages);
    return <Screen title="독후감" scroll={false} back={back}>
        <FlatList testID="report-list" style={styles.list} contentContainerStyle={page.items.length > 0 ? [styles.group, styles.listContent] : undefined}
            data={page.items} keyExtractor={({ report }) => report.id} initialNumToRender={REPORT_PAGE_SIZE}
            onEndReached={() => { if (page.hasMore) setPages(value => value + 1); }} onEndReachedThreshold={0.5}
            ListEmptyComponent={<StateView kind="empty" message="아직 독후감이 없어요. 책을 읽고 느낀 점을 남겨 주세요." />}
            renderItem={({ item, index }) => <ReportRow bookId={id} report={item.report} number={item.number} divider={index > 0} />} />
    </Screen>;
}
