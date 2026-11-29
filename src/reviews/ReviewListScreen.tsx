import { uuid } from 'expo';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState, type PropsWithChildren, type ReactNode } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { Card, Screen, SecondaryButton, StateView } from '../components';
import type { RecordRepository } from '../db/repository';
import type { ReviewRecord } from '../db/schema';
import { requestMixedVisibilityCheck } from './mixedVisibilityCheck';
import { useReviewRecords } from './useReviewRecords';
import { reviewStyles as styles } from './styles';
import { colors, sizes } from '../theme';
import { bookOneLine, conflictLockMessage, hasOneLineConflict, numberedBookReports, reportPreview } from '../domain/reviewRules';
import { BookHeader, useBookVisibility } from './BookHeader';
import { EditIconAction, HeaderAction, ReportRow, SeeAllButton } from './ReportRow';

/**
 * S-50 감상 · FR-07, FR-08 (#146): 맨 위에 책 정보 한 줄, 그 아래 한줄평 카드 하나와 최근 독후감 3개.
 * 독후감 행을 누르면 독후감 상세(전체 글 + 수정·삭제), "전체 보기"는 독후감 전체 목록을 연다.
 * 모든 기록은 기기 DB에서 읽고 쓰며(NFR-04) 서버를 직접 부르지 않는다.
 */
export function ReviewListScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { records, retry } = useReviewRecords(id);
    // #146 FR-08: 공개 범위는 책 단위라 책 정보 줄에 한 번만 보인다. 책 상세의 "감상 공개" 스위치와 같은 값이다.
    const visibility = useBookVisibility(id, records.kind === 'ready' ? records.reviews : undefined);
    // #140 책이 지워졌으면 마이로, 아니면 책 상세로 제목 줄 < 버튼이 돌아간다.
    const back = records.kind === 'ready' && !records.book
        ? () => router.dismissTo('/(tabs)/my')
        : () => router.dismissTo({ pathname: '/book/[id]', params: { id } });
    return <Screen title="감상" back={back}>
        {records.kind !== 'ready' ? <StateView kind={records.kind} onRetry={records.kind === 'error' ? retry : undefined} /> : !records.book && records.conflicts.length === 0 ? (
            <StateView kind="empty" message="책을 찾을 수 없어요. 삭제된 책인지 확인해 주세요." />
        ) : <>
            <BookHeader title={records.book?.title ?? '삭제된 책'} author={records.book?.author} coverUrl={records.book?.coverUrl} visibility={visibility} />
            {records.conflicts.length > 0 && <View style={styles.section}>
                {records.conflicts.map(review => <ReviewConflictCard key={review.id} review={review} repository={records.repository} />)}
            </View>}
            <ReviewSections bookId={id} canWrite={Boolean(records.book)} reviews={records.reviews.filter(review => !review.conflict)}
                oneLineLocked={hasOneLineConflict(records.conflicts)} />
        </>}
    </Screen>;
}

/**
 * S-50: 한줄평과 최근 독후감 3개(#146). 바깥 카드 없이 섹션 제목 줄 아래에 카드를 둔다. 쓰기·수정은 S-51·S-53을 그대로 쓴다.
 * 한줄평은 제목 오른쪽에 있으면 "수정", 없으면 "+ 쓰기". 독후감은 제목 옆에 개수, 오른쪽에 "+ 쓰기" 주 버튼, 그 아래 행마다 흰 카드.
 */
function ReviewSections({ bookId, canWrite, reviews, oneLineLocked }: {
    bookId: string; canWrite: boolean; reviews: ReviewRecord[]; oneLineLocked: boolean;
}) {
    const oneLine = bookOneLine(reviews);
    const reports = numberedBookReports(reviews);
    const preview = reportPreview(reports);
    const editOneLine = () => router.push({ pathname: '/book/[id]/review/one-line', params: { id: bookId } });
    const lockedReason = oneLineLocked ? (oneLine ? conflictLockMessage : '동기화 충돌을 먼저 해결하면 한줄평을 쓸 수 있어요.') : undefined;
    return <>
        {/* 한줄평은 책마다 하나라 있으면 연필 아이콘("한줄평 수정"), 없으면 "+ 쓰기"다. 카드를 눌러도 수정이고, 삭제는 S-51 수정 화면 안에 있다. */}
        <Section testID="one-line-section" title="한줄평" action={canWrite
            ? oneLine
                ? <EditIconAction label="한줄평 수정" disabled={oneLineLocked} hint={lockedReason} onPress={editOneLine} />
                : <HeaderAction label="한줄평 쓰기" text="쓰기" icon="plus" disabled={oneLineLocked} hint={lockedReason} onPress={editOneLine} />
            : undefined}>
            {oneLine ? <OneLineCard oneLine={oneLine} canWrite={canWrite} lockedReason={lockedReason} onPress={editOneLine} />
                : <Text style={styles.placeholder}>아직 한줄평이 없어요.</Text>}
            {canWrite && lockedReason && <Text style={styles.meta}>{lockedReason}</Text>}
        </Section>
        <Section testID="report-section" title="독후감" count={reports.length} action={canWrite
            ? <PillButton label="독후감 쓰기" text="쓰기" onPress={() => router.push({ pathname: '/book/[id]/review/report', params: { id: bookId } })} />
            : undefined}>
            {reports.length === 0 ? <Text style={styles.placeholder}>아직 독후감이 없어요. 책을 읽고 느낀 점을 남겨 주세요.</Text>
                // 제목 줄은 한줄평과 같은 자리에 두고, 테두리는 카드들(과 전체 보기)만 감싼다.
                : <View testID="report-group" style={[styles.reportList, styles.reportBorder]}>
                    {preview.items.map(({ report, number }) => <ReportRow key={report.id} bookId={bookId} report={report} number={number} />)}
                    {preview.hasMore && <SeeAllButton count={reports.length}
                        onPress={() => router.push({ pathname: '/book/[id]/review/reports', params: { id: bookId } })} />}
                </View>}
        </Section>
    </>;
}

/**
 * #146 S-50: 섹션. 제목 줄(굵은 제목, 있으면 옆에 muted 개수, 오른쪽 action) 아래에 내용. 섹션을 감싸는 카드·테두리는 없다.
 * 제목 줄은 action 유무와 상관없이 minTouch 높이이고, 큰 글자로 줄이 모자라면 action이 다음 줄로 내려간다.
 */
function Section({ testID, title, count, action, children }: PropsWithChildren<{ testID: string; title: string; count?: number; action?: ReactNode }>) {
    return <View testID={testID} style={styles.section}>
        <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
                <Text accessibilityRole="header" accessibilityLabel={count === undefined ? title : `${title} ${count}개`} style={styles.sectionTitle}>{title}</Text>
                {count !== undefined && <Text accessible={false} style={styles.sectionCount}>{count}</Text>}
            </View>
            {action}
        </View>
        {children}
    </View>;
}

/** #146 S-50: 독후감 "+ 쓰기" 작은 주 버튼(espresso 바탕, camel 글자, 둥근 알약). 보이는 알약은 작고, 누르는 영역은 가로·세로 44dp 이상이다. */
function PillButton({ label, text, onPress }: { label: string; text: string; onPress: () => void }) {
    return <Pressable testID="report-write" accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
        style={({ pressed }) => [styles.pillTouch, pressed && styles.dimmed]}>
        <View style={styles.pill}>
            <MaterialCommunityIcons name="plus" size={sizes.icon * 0.75} color={colors.brand.camel}
                accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
            <Text style={styles.pillText}>{text}</Text>
        </View>
    </Pressable>;
}

/**
 * #146 S-50: 한줄평 카드. sandSoft 바탕에 왼쪽 camel 세로 줄, camel 큰 따옴표 뒤에 문장(medium). 누르면 S-51 수정을 연다.
 * 한줄평이 든 충돌 감상이 있으면 누를 수 없고 이유를 함께 알린다. 삭제된 책은 누를 수 없다.
 */
function OneLineCard({ oneLine, canWrite, lockedReason, onPress }: {
    oneLine: ReviewRecord; canWrite: boolean; lockedReason?: string; onPress: () => void;
}) {
    const content = <>
        <View style={styles.quoteRow}>
            <Text accessible={false} style={styles.quoteMark}>{'\u201C'}</Text>
            <Text style={styles.oneLine}>{oneLine.oneLine}</Text>
        </View>
        {oneLine.syncPending && <Text style={styles.meta}>기기에 저장됨 · 동기화 대기</Text>}
    </>;
    if (!canWrite) return <View testID="one-line-card" style={styles.oneLineCard}>{content}</View>;
    const disabled = lockedReason !== undefined;
    return <Pressable testID="one-line-card" accessibilityRole="button" accessibilityLabel={`한줄평, ${oneLine.oneLine ?? ''}`}
        accessibilityHint={lockedReason ?? '누르면 한줄평을 고칠 수 있어요.'}
        accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
        style={({ pressed }) => [styles.oneLineCard, pressed && styles.oneLinePressed, disabled && styles.dimmed]}>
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
