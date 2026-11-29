import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { PropsWithChildren, ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { ReviewRecord } from '../db/schema';
import { reportDate } from '../domain/reviewRules';
import { Chip } from './Chip';
import { colors, sizes, spacing } from '../theme';
import { reviewStyles as styles } from './styles';

const hiddenIcon = { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

/**
 * #146 S-50: 섹션 제목 오른쪽의 작은 글자 버튼. 아이콘(앞: 연필·plus / 뒤: chevron)과 글자를 한 버튼으로 묶고 사이는 spacing.xs, muted다.
 * 감상 화면 한줄평의 연필 + "수정"이 쓴다. 누르는 영역은 가로·세로 44dp 이상이다. 막혀 있으면 비활성 상태와 이유를 함께 알린다.
 */
export function HeaderAction({ testID, label, text, icon, onPress, disabled = false, hint }: {
    testID?: string; label: string; text: string; icon?: 'plus' | 'chevron-right' | 'pencil-outline'; onPress: () => void; disabled?: boolean; hint?: string;
}) {
    const iconView = icon && <MaterialCommunityIcons testID={testID && `${testID}-icon`} name={icon} size={sizes.icon * 0.75} color={colors.text.muted} {...hiddenIcon} />;
    return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled }}
        disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.headerAction, (pressed || disabled) && styles.dimmed]}>
        {icon !== 'chevron-right' && iconView}
        <Text style={styles.headerActionText}>{text}</Text>
        {icon === 'chevron-right' && iconView}
    </Pressable>;
}

const iconSize = sizes.icon * 0.75;

/**
 * #146 S-50: 한줄평·독후감 제목 줄 오른쪽의 "+ 쓰기" 작은 주 버튼(espresso 바탕, camel 글자·아이콘, 둥근 알약). 두 섹션이 같은 모양이다.
 * 보이는 알약은 작고, 누르는 영역은 둘레의 투명한 칸으로 가로·세로 44dp 이상이다. 막혀 있으면 비활성 상태와 이유를 함께 알린다.
 */
export function WriteButton({ testID, label, onPress, disabled = false, hint }: {
    testID: string; label: string; onPress: () => void; disabled?: boolean; hint?: string;
}) {
    return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint}
        accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
        style={({ pressed }) => [styles.pillTouch, (pressed || disabled) && styles.dimmed]}>
        <View style={styles.pill}>
            <MaterialCommunityIcons name="plus" size={iconSize} color={colors.brand.camel} {...hiddenIcon} />
            <Text style={styles.pillText}>쓰기</Text>
        </View>
    </Pressable>;
}

/** #146 동그란 배경 아이콘 버튼의 원 지름(36): 제목 줄(minTouch 44)보다 작아 줄 높이를 키우지 않는다. */
export const roundIconSize = sizes.minTouch - spacing.sm;

/**
 * #146 S-50: 제목 줄 오른쪽 아이콘 버튼(연필 pencil-outline·휴지통 trash-can-outline, 설정 닉네임 수정과 같은 크기, muted).
 * round면 지름 36 chip 원 안에 아이콘을 둔다(독후감 상세·한줄평 수정 화면). 누르는 영역은 hitSlop으로 가로·세로 44dp 이상이다.
 * 막혀 있으면 비활성 상태와 이유를 함께 알린다.
 */
export function IconAction({ testID, icon, label, onPress, disabled = false, hint, round = false }: {
    testID: string; icon: 'pencil-outline' | 'trash-can-outline'; label: string; onPress: () => void; disabled?: boolean; hint?: string; round?: boolean;
}) {
    return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint}
        accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
        hitSlop={(sizes.minTouch - (round ? roundIconSize : iconSize)) / 2}
        style={({ pressed }) => [styles.iconAction, round && styles.roundIcon, (pressed || disabled) && styles.dimmed]}>
        <MaterialCommunityIcons testID={`${testID}-icon`} name={icon} size={iconSize} color={colors.text.muted} {...hiddenIcon} />
    </Pressable>;
}

/**
 * #146 S-50 · #148 S-70~76·S-80: 감상 카드 한 장(테두리 있는 흰 카드). 첫 줄 제목(굵게, 있으면 옆에 칩), 둘째 줄 미리보기 1줄,
 * 맨 아래 날짜(작게, muted) 순서다. 독후감 카드·라운지 감상 카드·좋아요한 감상 사람 줄이 같이 쓴다.
 * - leading: 왼쪽 칸(예: 작은 표지). trailing: 오른쪽 아래 칸으로 누르는 영역 안에 있다(예: 보기만 하는 하트 수).
 * - accessory: 오른쪽 아래의 따로 누르는 버튼(예: 좋아요). 카드 글 칸만 onPress로 눌리고 accessory는 그 밖에 둔다.
 * 스크린리더는 label 하나로 읽는다. 큰 글자에서는 제목이 줄바꿈되고 미리보기는 한 줄에서 줄인다.
 */
export function ReportCard({ testID, title, badge, preview, date, label, hint, onPress, leading, trailing, accessory }: {
    testID?: string; title: string; badge?: string; preview?: string; date?: string | null; label: string; hint?: string;
    onPress: () => void; leading?: ReactNode; trailing?: ReactNode; accessory?: ReactNode;
}) {
    const side = Boolean(leading || trailing || accessory);
    const content = <>
        {leading}
        <View style={[styles.reportText, side && styles.reportTextSide]}>
            <View style={styles.reportTitleRow}>
                <Text style={styles.reportNumber}>{title}</Text>
                {badge ? <Chip testID={testID && `${testID}-badge`} text={badge} /> : null}
            </View>
            {preview !== undefined && <Text numberOfLines={1} style={styles.body}>{preview}</Text>}
            {date ? <Text style={styles.meta}>{date}</Text> : null}
        </View>
        {trailing}
    </>;
    if (!accessory) {
        return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} onPress={onPress}
            style={({ pressed }) => [styles.reportRow, side && styles.reportRowSide, pressed && styles.pressed]}>
            {content}
        </Pressable>;
    }
    return <View testID={testID && `${testID}-card`} style={[styles.reportRow, styles.reportRowSide, styles.reportRowSplit]}>
        <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} onPress={onPress}
            style={({ pressed }) => [styles.reportPress, pressed && styles.pressed]}>
            {content}
        </Pressable>
        <View style={styles.reportSide}>{accessory}</View>
    </View>;
}

/**
 * #146 S-50: 독후감 한 행(ReportCard). 첫 줄 "독후감 N"(굵게), 둘째 줄 미리보기 1줄, 맨 아래 처음 쓴 날짜(작게, muted).
 * 카드 전체를 누르면 독후감 상세를 연다. 번호는 쓴 순서(가장 오래된 것이 1)다(#95).
 * 스크린리더는 "독후감 2, 본문, 2026년 11월 15일"로 읽는다. 공개 범위는 책 정보 줄에 한 번만 보인다.
 */
export function ReportRow({ bookId, report, number }: { bookId: string; report: ReviewRecord; number: number }) {
    const date = reportDate(report.createdAt);
    const body = report.body?.trim() ?? '';
    return <ReportCard testID="report-row" title={`독후감 ${number}`} preview={body} date={date.text}
        label={`독후감 ${number}, ${body}, ${date.label}`} hint="전체 글을 보고 고치거나 지울 수 있어요."
        onPress={() => router.push({ pathname: '/book/[id]/review/reports/[reviewId]', params: { id: bookId, reviewId: report.id } })} />;
}

/**
 * #146 S-50: 마지막 독후감 카드 아래 가운데의 "전체 보기 (N) ›". 보이는 알약은 글자 크기만큼(좌우 spacing.md)이고,
 * 누르는 영역은 그 둘레의 투명한 칸으로 가로·세로 44dp 이상이다.
 * #148 text·label·icon을 주면 같은 알약으로 다른 글을 보여 준다(예: 좋아요한 감상의 "2명 더 보기 ⌄").
 */
export function SeeAllButton({ count, onPress, testID = 'report-see-all', text, label, icon = 'chevron-right' }: {
    count: number; onPress: () => void; testID?: string; text?: string; label?: string; icon?: 'chevron-right' | 'chevron-down';
}) {
    return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label ?? `독후감 전체 보기, ${count}개`} onPress={onPress}
        style={({ pressed }) => [styles.seeAllTouch, pressed && styles.dimmed]}>
        <View testID={`${testID}-pill`} style={styles.seeAll}>
            <Text style={styles.seeAllText}>{text ?? `전체 보기 (${count})`}</Text>
            <MaterialCommunityIcons name={icon} size={sizes.icon * 0.75} color={colors.brand.espresso} {...hiddenIcon} />
        </View>
    </Pressable>;
}

/**
 * #146 S-50 · #148: 섹션. 제목 줄(굵은 제목, 있으면 옆에 muted 개수, 오른쪽 action) 아래에 내용. 섹션을 감싸는 카드·테두리는 없다.
 * 제목 줄은 action 유무와 상관없이 minTouch 높이이고, 큰 글자로 줄이 모자라면 action이 다음 줄로 내려간다.
 */
export function ReviewSection({ testID, title, count, action, children }: PropsWithChildren<{ testID: string; title: string; count?: number; action?: ReactNode }>) {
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

/** #146 S-50 · #148: 독후감 카드들(과 전체 보기)만 감싸는 얇은 테두리 묶음. */
export function ReportGroup({ testID = 'report-group', children }: PropsWithChildren<{ testID?: string }>) {
    return <View testID={testID} style={[styles.reportList, styles.reportBorder]}>{children}</View>;
}
