import { uuid } from 'expo';
import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { Card, Screen, SecondaryButton, StateView } from '../components';
import type { RecordRepository } from '../db/repository';
import type { ReviewRecord } from '../db/schema';
import { requestMixedVisibilityCheck } from './mixedVisibilityCheck';
import { useReviewRecords } from './useReviewRecords';
import { reviewStyles as styles } from './styles';
import { bookOneLine, conflictLockMessage, hasOneLineConflict, numberedBookReports, reportPreview } from '../domain/reviewRules';
import { confirmDelete } from './CardActions';
import { removeReviewKeepingVisibility } from './removeReview';
import { BookHeader, HeaderAction, ReportRow, VisibilityChip } from './ReportRow';

/**
 * S-50 감상 · FR-07, FR-08 (#146): 맨 위에 책 정보 한 줄, 그 아래 한줄평 카드 하나와 최근 독후감 3개.
 * 독후감 행을 누르면 독후감 상세(전체 글 + 수정·삭제), "전체 보기"는 독후감 전체 목록을 연다.
 * 모든 기록은 기기 DB에서 읽고 쓰며(NFR-04) 서버를 직접 부르지 않는다.
 */
export function ReviewListScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { records, retry } = useReviewRecords(id);
    const [deleteError, setDeleteError] = useState(false);
    // #140 책이 지워졌으면 마이로, 아니면 책 상세로 제목 줄 < 버튼이 돌아간다.
    const back = records.kind === 'ready' && !records.book
        ? () => router.dismissTo('/(tabs)/my')
        : () => router.dismissTo({ pathname: '/book/[id]', params: { id } });
    return <Screen title="감상" back={back}>
        {records.kind !== 'ready' ? <StateView kind={records.kind} onRetry={records.kind === 'error' ? retry : undefined} /> : !records.book && records.conflicts.length === 0 ? (
            <StateView kind="empty" message="책을 찾을 수 없어요. 삭제된 책인지 확인해 주세요." />
        ) : <>
            <BookHeader title={records.book?.title ?? '삭제된 책'} author={records.book?.author} coverUrl={records.book?.coverUrl} />
            {deleteError && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
                삭제하지 못했어요. 동기화 충돌이 있는지 확인하고 다시 시도해 주세요.
            </Text>}
            {records.conflicts.length > 0 && <View style={styles.section}>
                {records.conflicts.map(review => <ReviewConflictCard key={review.id} review={review} repository={records.repository} />)}
            </View>}
            <ReviewSections bookId={id} canWrite={Boolean(records.book)} reviews={records.reviews.filter(review => !review.conflict)}
                oneLineLocked={hasOneLineConflict(records.conflicts)} repository={records.repository} onDeleteError={setDeleteError} />
        </>}
    </Screen>;
}

/** S-50: 책의 한줄평 카드 하나와 최근 독후감 3개. 쓰기·수정은 S-51·S-53을 그대로 쓴다. */
function ReviewSections({ bookId, canWrite, reviews, oneLineLocked, repository, onDeleteError }: {
    bookId: string; canWrite: boolean; reviews: ReviewRecord[]; oneLineLocked: boolean; repository: RecordRepository; onDeleteError: (failed: boolean) => void;
}) {
    const oneLine = bookOneLine(reviews);
    const reports = numberedBookReports(reviews);
    const preview = reportPreview(reports);
    const editOneLine = () => router.push({ pathname: '/book/[id]/review/one-line', params: { id: bookId } });
    // #91: 한줄평 삭제는 확인 뒤 tombstone으로 남긴다. 실패하면 카드를 그대로 두고 알린다.
    const removeOneLine = () => confirmDelete(() => {
        try { removeReviewKeepingVisibility(repository, bookId, () => repository.reviews.deleteOneLine(bookId)); onDeleteError(false); }
        catch { onDeleteError(true); }
    });
    const lockedReason = oneLineLocked ? (oneLine ? conflictLockMessage : '동기화 충돌을 먼저 해결하면 한줄평을 쓸 수 있어요.') : undefined;
    return <>
        <View style={styles.section}>
            <View style={styles.sectionHeader}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>한줄평</Text>
                {canWrite && oneLine && <HeaderAction label="한줄평 삭제" text="삭제" disabled={oneLineLocked} hint={lockedReason} onPress={removeOneLine} />}
            </View>
            <OneLineCard oneLine={oneLine} canWrite={canWrite} lockedReason={lockedReason} onPress={editOneLine} />
            {canWrite && lockedReason && <Text style={styles.meta}>{lockedReason}</Text>}
        </View>
        <View style={styles.section}>
            <View style={styles.sectionHeader}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>독후감</Text>
                {canWrite && <HeaderAction label="독후감 쓰기" text="쓰기" icon="plus"
                    onPress={() => router.push({ pathname: '/book/[id]/review/report', params: { id: bookId } })} />}
                {preview.hasMore && <HeaderAction label={`독후감 전체 보기, ${reports.length}개`} text="전체 보기" icon="chevron-right"
                    onPress={() => router.push({ pathname: '/book/[id]/review/reports', params: { id: bookId } })} />}
            </View>
            {reports.length === 0 ? <StateView kind="empty" message="아직 독후감이 없어요. 책을 읽고 느낀 점을 남겨 주세요." />
                : <View style={styles.reportList}>
                    {preview.items.map(({ report, number }) => <ReportRow key={report.id} bookId={bookId} report={report} number={number} />)}
                </View>}
        </View>
    </>;
}

/**
 * #146 S-50: 한줄평 카드. 있으면 문장을 크게 보여 주고 누르면 S-51 수정, 없으면 안내를 muted로 보여 주고 누르면 S-51 쓰기.
 * 한줄평이 든 충돌 감상이 있으면 누를 수 없고 이유를 함께 알린다. 삭제된 책은 누를 수 없다.
 */
function OneLineCard({ oneLine, canWrite, lockedReason, onPress }: {
    oneLine?: ReviewRecord; canWrite: boolean; lockedReason?: string; onPress: () => void;
}) {
    const content = oneLine ? <>
        <VisibilityChip visibility={oneLine.visibility} />
        <Text style={styles.oneLine}>{oneLine.oneLine}</Text>
        {oneLine.syncPending && <Text style={styles.meta}>기기에 저장됨 · 동기화 대기</Text>}
    </> : <Text style={styles.placeholder}>{canWrite ? '+ 이 책을 한마디로 남겨 보세요' : '아직 한줄평이 없어요.'}</Text>;
    if (!canWrite) return <View testID="one-line-card" style={styles.card}>{content}</View>;
    const disabled = lockedReason !== undefined;
    return <Pressable testID="one-line-card" accessibilityRole="button" accessibilityLabel={oneLine ? '한줄평 수정' : '한줄평 쓰기'}
        accessibilityHint={lockedReason ?? (oneLine ? oneLine.oneLine ?? undefined : '이 책을 한마디로 남겨 보세요')}
        accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
        style={({ pressed }) => [styles.card, pressed && styles.pressed, disabled && styles.dimmed]}>
        {content}
    </Pressable>;
}

function ReviewConflictCard({ review, repository }: { review: ReviewRecord; repository: RecordRepository }) {
    const [error, setError] = useState(false);
    const latest = review.conflict?.latest;
    const visibilityLabel = (visibility: ReviewRecord['visibility']) => visibility === 'PUBLIC' ? '공개' : '비공개';
    const resolve = (visibility: ReviewRecord['visibility']) => {
        try { repository.reviews.resolveConflict(review.id, latest?.version ?? null, visibility, uuid.v4()); }
        catch { setError(true); return; }
        // 감상마다 공개 범위를 고르므로 책의 다른 감상과 섞였을 수 있다. 섞였으면 앱 전체 알림이 하나로 맞추게 한다.
        requestMixedVisibilityCheck();
    };
    return <Card>
        <Text accessibilityRole="header" style={styles.heading}>감상 동기화 충돌</Text>
        <Text style={styles.meta}>{review.deleted ? '기기에 저장된 삭제 요청' : `기기에 보관한 초안 · ${visibilityLabel(review.visibility)}`}</Text>
        {review.oneLine ? <Text style={styles.body}>{review.oneLine}</Text> : null}
        {review.body ? <Text style={styles.body}>{review.body}</Text> : null}
        <Text accessibilityLiveRegion="polite" style={latest ? styles.label : styles.meta}>
            {latest === undefined ? '인터넷에 연결되면 최신 감상을 확인해요.'
                : latest === null ? '서버에서 삭제된 감상이에요.'
                    : `서버의 최신 감상 · ${visibilityLabel(latest.visibility)}`}
        </Text>
        {latest !== undefined && <>
            {latest?.oneLine ? <Text style={styles.body}>{latest.oneLine}</Text> : null}
            {latest?.body ? <Text style={styles.body}>{latest.body}</Text> : null}
            {review.deleted
                ? <SecondaryButton label={latest === null ? '삭제 확인' : '최신 감상 삭제'} onPress={() => resolve(review.visibility)} />
                : <>
                    <SecondaryButton label="초안을 비공개로 저장" onPress={() => resolve('PRIVATE')} />
                    <SecondaryButton label="초안을 공개로 저장" onPress={() => resolve('PUBLIC')} />
                </>}
        </>}
        <Text style={styles.meta}>충돌을 해결하면 이 감상을 수정·삭제할 수 있어요.</Text>
        {error && <Text accessibilityRole="alert" style={styles.error}>저장하지 못했어요. 최신 감상을 확인하고 다시 시도해 주세요.</Text>}
    </Card>;
}
