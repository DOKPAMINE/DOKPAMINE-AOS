import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import type { ReviewRecord } from '../db/schema';
import { reportHeading } from '../domain/reviewRules';
import { LikedCover } from '../my/LikedCover';
import { colors, sizes } from '../theme';
import { reviewStyles as styles } from './styles';

export const visibilityChipText = (visibility: ReviewRecord['visibility']) => visibility === 'PUBLIC' ? '공개' : '비공개';

/** #146 S-50: 공개/비공개 작은 칩. 색이 아니라 글자로 구분한다. */
export function VisibilityChip({ visibility }: { visibility: ReviewRecord['visibility'] }) {
    return <Text testID="visibility-chip" style={styles.chip}>{visibilityChipText(visibility)}</Text>;
}

/** #146 S-50 맨 위 책 정보 한 줄. 표지가 없거나 못 불러오면 책 아이콘 칸이다(LikedCover). 표지는 꾸밈이라 보조 기술에서 숨긴다. */
export function BookHeader({ title, author, coverUrl }: { title: string; author?: string | null; coverUrl?: string | null }) {
    return <View testID="review-book" style={styles.bookRow}>
        <LikedCover key={coverUrl ?? 'none'} uri={coverUrl} width={sizes.minTouch} />
        <View style={styles.bookText}>
            <Text style={styles.heading}>{title}</Text>
            {author ? <Text style={styles.meta}>{author}</Text> : null}
        </View>
    </View>;
}

/** #146 S-50: 섹션 제목 오른쪽의 작은 글자 버튼("+ 쓰기"·"전체 보기 ›"·"삭제"). 누르는 영역은 44dp 이상이다. */
export function HeaderAction({ label, text, icon, onPress, disabled = false, hint }: {
    label: string; text: string; icon?: 'plus' | 'chevron-right'; onPress: () => void; disabled?: boolean; hint?: string;
}) {
    const iconView = icon && <MaterialCommunityIcons name={icon} size={sizes.icon * 0.75} color={colors.text.muted}
        accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
    return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled }}
        disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.headerAction, (pressed || disabled) && styles.dimmed]}>
        {icon === 'plus' && iconView}
        <Text style={styles.headerActionText}>{text}</Text>
        {icon === 'chevron-right' && iconView}
    </Pressable>;
}

/**
 * #146 S-50: 독후감 한 행. 번호·처음 쓴 날짜(#95), 공개/비공개 칩, 본문 2줄 미리보기를 보여 주고 누르면 독후감 상세를 연다.
 * 스크린리더는 "독후감 2, 2026년 11월 15일, 공개, 본문"으로 읽는다.
 */
export function ReportRow({ bookId, report, number }: { bookId: string; report: ReviewRecord; number: number }) {
    const heading = reportHeading(number, report.createdAt);
    const body = report.body?.trim() ?? '';
    return <Pressable testID="report-row" accessibilityRole="button" accessibilityHint="전체 글을 보고 고치거나 지울 수 있어요."
        accessibilityLabel={`${heading.label}, ${visibilityChipText(report.visibility)}, ${body}`}
        onPress={() => router.push({ pathname: '/book/[id]/review/reports/[reviewId]', params: { id: bookId, reviewId: report.id } })}
        style={({ pressed }) => [styles.reportRow, pressed && styles.pressed]}>
        <View style={styles.rowTop}>
            <Text style={styles.label}>{heading.text}</Text>
            <VisibilityChip visibility={report.visibility} />
        </View>
        <Text numberOfLines={2} style={styles.body}>{body}</Text>
    </Pressable>;
}
