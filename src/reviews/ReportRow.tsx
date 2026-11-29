import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import type { ReviewRecord } from '../db/schema';
import { reportDate } from '../domain/reviewRules';
import { colors, sizes } from '../theme';
import { reviewStyles as styles } from './styles';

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
 * #146 S-50: 독후감 한 행(테두리 있는 흰 카드 하나). 첫 줄 왼쪽 "독후감 N"(굵게), 오른쪽 처음 쓴 날짜(작게, muted), 둘째 줄 미리보기 1줄.
 * 카드 전체를 누르면 독후감 상세를 연다. 번호는 쓴 순서(가장 오래된 것이 1)다(#95).
 * 스크린리더는 "독후감 2, 본문, 2026년 11월 15일"로 읽는다. 공개 범위는 책 정보 줄에 한 번만 보인다.
 */
export function ReportRow({ bookId, report, number }: { bookId: string; report: ReviewRecord; number: number }) {
    const date = reportDate(report.createdAt);
    const body = report.body?.trim() ?? '';
    return <Pressable testID="report-row" accessibilityRole="button" accessibilityHint="전체 글을 보고 고치거나 지울 수 있어요."
        accessibilityLabel={`독후감 ${number}, ${body}, ${date.label}`}
        onPress={() => router.push({ pathname: '/book/[id]/review/reports/[reviewId]', params: { id: bookId, reviewId: report.id } })}
        style={({ pressed }) => [styles.reportRow, pressed && styles.pressed]}>
        <View style={styles.reportRowTop}>
            <Text style={styles.reportNumber}>독후감 {number}</Text>
            <Text style={styles.meta}>{date.text}</Text>
        </View>
        <Text numberOfLines={1} style={styles.body}>{body}</Text>
    </Pressable>;
}

/** #146 S-50: 독후감 카드들 아래의 "독후감 전체 보기 (N) ›". 흰 카드와 같은 모양의 넓은 테두리 버튼에 글자를 가운데 둔다. 44dp 이상. */
export function SeeAllButton({ count, onPress }: { count: number; onPress: () => void }) {
    return <Pressable testID="report-see-all" accessibilityRole="button" accessibilityLabel={`독후감 전체 보기, ${count}개`} onPress={onPress}
        style={({ pressed }) => [styles.seeAll, pressed && styles.pressed]}>
        <Text style={styles.seeAllText}>독후감 전체 보기 ({count})</Text>
        <MaterialCommunityIcons name="chevron-right" size={sizes.icon * 0.75} color={colors.text.muted} {...hiddenIcon} />
    </Pressable>;
}
