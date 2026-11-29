import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import type { ReviewRecord } from '../db/schema';
import { reportHeading } from '../domain/reviewRules';
import { colors, sizes } from '../theme';
import { reviewStyles as styles } from './styles';

export const visibilityChipText = (visibility: ReviewRecord['visibility']) => visibility === 'PUBLIC' ? '공개' : '비공개';

/** #146 S-50: 공개/비공개 작은 칩. 글자 크기만큼만 차지하고, 색이 아니라 글자로 구분한다. */
export function VisibilityChip({ visibility }: { visibility: ReviewRecord['visibility'] }) {
    return <Text testID="visibility-chip" style={styles.chip}>{visibilityChipText(visibility)}</Text>;
}

const hiddenIcon = { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

/** #146 S-50: 섹션 제목 오른쪽·제목 줄 오른쪽의 작은 글자 버튼("+ 쓰기"·"전체 보기 ›"·"수정"). 누르는 영역은 44dp 이상이다. */
export function HeaderAction({ label, text, icon, onPress, disabled = false, hint }: {
    label: string; text: string; icon?: 'plus' | 'chevron-right'; onPress: () => void; disabled?: boolean; hint?: string;
}) {
    const iconView = icon && <MaterialCommunityIcons name={icon} size={sizes.icon * 0.75} color={colors.text.muted} {...hiddenIcon} />;
    return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled }}
        disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.headerAction, (pressed || disabled) && styles.dimmed]}>
        {icon === 'plus' && iconView}
        <Text style={styles.headerActionText}>{text}</Text>
        {icon === 'chevron-right' && iconView}
    </Pressable>;
}

/**
 * #146 S-50: 독후감 한 행. 번호와 처음 쓴 날짜(#95), 공개/비공개 칩, 본문 2줄 미리보기를 보여 주고 오른쪽 끝 "›"로 눌린다는 것을 알린다.
 * 번호는 쓴 순서(가장 오래된 것이 1)다. 누르면 독후감 상세를 연다. 스크린리더는 "독후감 2, 2026년 11월 15일, 공개, 본문"으로 읽는다.
 */
export function ReportRow({ bookId, report, number }: { bookId: string; report: ReviewRecord; number: number }) {
    const date = reportHeading(number, report.createdAt);
    const body = report.body?.trim() ?? '';
    return <Pressable testID="report-row" accessibilityRole="button" accessibilityHint="전체 글을 보고 고치거나 지울 수 있어요."
        accessibilityLabel={`${date.label}, ${visibilityChipText(report.visibility)}, ${body}`}
        onPress={() => router.push({ pathname: '/book/[id]/review/reports/[reviewId]', params: { id: bookId, reviewId: report.id } })}
        style={({ pressed }) => [styles.reportRow, pressed && styles.pressed]}>
        <View style={styles.reportRowText}>
            <View style={styles.rowTop}>
                <Text style={styles.label}>{date.text}</Text>
                <VisibilityChip visibility={report.visibility} />
            </View>
            <Text numberOfLines={2} style={styles.body}>{body}</Text>
        </View>
        <MaterialCommunityIcons testID="report-row-chevron" name="chevron-right" size={sizes.icon} color={colors.text.muted} {...hiddenIcon} />
    </Pressable>;
}
