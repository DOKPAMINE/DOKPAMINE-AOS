import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen, StateView } from '../components';
import {
    booksReadByDate, calendarDate, calendarDuration, calendarWeeks, dayCovers, monthlyStats,
    moveCalendarMonth,
} from '../domain/calendarRules';
import { isHorizontalSwipe, swipeMonthDelta } from '../domain/calendarSwipe';
import { BookCover } from '../shelf/BookCover';
import { colors, fontFamilies, radii, sizes, spacing, typography } from '../theme';
import { DayCovers } from './DayCovers';
import { MonthlyStatistics } from './MonthlyStatistics';
import { useCalendarRecords } from './useCalendarRecords';

/** #152 S-61 기록 카드의 작은 표지 폭. BookCover가 2:3이라 40×60이다. */
const DAY_BOOK_COVER_WIDTH = sizes.minTouch - spacing.xs;
/** #152 달 이동 동그란 버튼 지름(32)과 chevron 아이콘 크기(18). 터치 영역은 hitSlop으로 sizes.minTouch(44)까지 넓힌다. */
const MONTH_BUTTON_SIZE = sizes.minTouch - spacing.md;
const MONTH_BUTTON_HIT_SLOP = (sizes.minTouch - MONTH_BUTTON_SIZE) / 2;
const MONTH_ICON_SIZE = sizes.icon - 6;
/** 달을 넘길 때 새 달이 미끄러져 들어오는 시간(ms) */
const SLIDE_DURATION = 220;
const FIRST_MONTH = '0000-01';
const LAST_MONTH = '9999-12';

const weekdays = ['일', '월', '화', '수', '목', '금', '토'];

type Tab = 'records' | 'stats';

/** S-60 독서 캘린더 · S-61 날짜별 기록 · S-62 월간 통계 / FR-05·FR-06 */
export function CalendarScreen() {
    const { date } = useLocalSearchParams<{ date?: string | string[] }>();
    const routeDate = typeof date === 'string' ? date : undefined;
    const { records, retry } = useCalendarRecords();

    if (records.kind !== 'ready') return (
        <Screen title="캘린더"><StateView kind={records.kind}
            message={records.kind === 'loading' ? '독서 기록을 불러오고 있어요.' : '독서 기록을 불러오지 못했어요.'}
            onRetry={records.kind === 'error' ? retry : undefined} /></Screen>
    );

    // 같은 탭으로 새 date가 전달되면 선택만 초기화하고 저장소 구독은 유지한다.
    return <CalendarContent key={routeDate ?? ''} initialDate={routeDate} records={records} />;
}

/** #152 "YYYY년 M월" 양옆의 작은 동그란 달 이동 버튼. 보이는 원은 32, 터치 영역은 hitSlop으로 44다. */
function MonthButton({ direction, disabled, onPress }: { direction: -1 | 1; disabled: boolean; onPress: () => void }) {
    return (
        <Pressable accessibilityRole="button" accessibilityLabel={direction < 0 ? '이전 달' : '다음 달'}
            accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} hitSlop={MONTH_BUTTON_HIT_SLOP}
            style={({ pressed }) => [styles.monthButton, (pressed || disabled) && styles.pressed]}>
            <Ionicons name={direction < 0 ? 'chevron-back' : 'chevron-forward'} size={MONTH_ICON_SIZE}
                color={colors.text.muted} accessible={false} />
        </Pressable>
    );
}

/** #152 기록/통계 전환 버튼 하나. 선택된 쪽은 espresso 배경·camel 글자·굵은 글씨로 색 외에도 구분한다. */
function SegmentButton({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
    return (
        <Pressable accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress}
            style={({ pressed }) => [styles.segment, selected && styles.segmentSelected, pressed && !selected && styles.pressed]}>
            <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{label}</Text>
        </Pressable>
    );
}

function CalendarContent({ initialDate, records }: {
    initialDate: string | undefined;
    records: Extract<ReturnType<typeof useCalendarRecords>['records'], { kind: 'ready' }>;
}) {
    const router = useRouter();
    const [selectedDate, setSelectedDate] = useState(() => calendarDate(initialDate, Date.now()));
    const [tab, setTab] = useState<Tab>('records');

    const month = selectedDate.slice(0, 7);
    // 날짜를 눌러도 다시 계산하지 않고, 저장소 변경으로 기록 배열이 바뀌거나 달이 바뀔 때만 한 달 치를 묶는다.
    const booksByDate = useMemo(() => booksReadByDate(records.sessions, records.books, month),
        [records.sessions, records.books, month]);
    const monthNumber = Number(month.slice(5));
    const monthLabel = `${Number(month.slice(0, 4))}년 ${monthNumber}월`;
    const dateLabel = `${monthNumber}월 ${Number(selectedDate.slice(8))}일`;
    // S-61은 달력 날짜 칸과 같은 계산 결과를 써서 책 순서·합계·삭제 처리가 어긋나지 않게 한다.
    const selectedBooks = booksByDate.get(selectedDate) ?? [];
    const stats = monthlyStats(records.sessions, records.books, month);
    const bookById = new Map(records.books.filter(book => !book.deleted).map(book => [book.id, book]));

    // #152 옆으로 밀어 달 넘기기. 달·카드 폭이 바뀔 때만 PanResponder를 다시 만든다(손을 뗀 뒤에만 달이 바뀌므로 밀던 중에는 그대로다).
    const [translateX] = useState(() => new Animated.Value(0));
    const [cardWidth, setCardWidth] = useState(0);
    const pan = useMemo(() => PanResponder.create({
        // 날짜 칸(Pressable)이 터치를 먼저 받아도 가로 이동이 세로보다 확실히 클 때만 가져온다. 탭과 세로 스크롤은 그대로다.
        onMoveShouldSetPanResponderCapture: (_, gesture) => isHorizontalSwipe(gesture.dx, gesture.dy),
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, gesture) => translateX.setValue(gesture.dx),
        onPanResponderRelease: (_, gesture) => {
            const delta = swipeMonthDelta(gesture.dx, gesture.vx, cardWidth);
            const blocked = delta === 0 || (delta < 0 ? month === FIRST_MONTH : month === LAST_MONTH);
            if (blocked) {
                Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start();
                return;
            }
            // 기존 버튼과 같은 달 변경 함수를 써서 선택 날짜 처리도 같다. 새 달은 민 방향의 반대쪽에서 미끄러져 들어온다.
            setSelectedDate(value => moveCalendarMonth(value, delta));
            translateX.setValue(delta > 0 ? cardWidth : -cardWidth);
            Animated.timing(translateX, { toValue: 0, duration: SLIDE_DURATION, useNativeDriver: true }).start();
        },
        onPanResponderTerminate: () => Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start(),
    }), [translateX, cardWidth, month]);

    const selectDate = (value: string) => {
        setSelectedDate(value);
        setTab('records');
    };

    return (
        <Screen title="캘린더">
            <View testID="calendar-card" style={styles.calendarCard} {...pan.panHandlers}
                onLayout={event => setCardWidth(event.nativeEvent.layout.width)}>
                <View style={styles.monthNavigation}>
                    <MonthButton direction={-1} disabled={month === FIRST_MONTH}
                        onPress={() => setSelectedDate(value => moveCalendarMonth(value, -1))} />
                    <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.monthHeading}>{monthLabel}</Text>
                    <MonthButton direction={1} disabled={month === LAST_MONTH}
                        onPress={() => setSelectedDate(value => moveCalendarMonth(value, 1))} />
                </View>
                <Animated.View testID="calendar-grid" accessibilityLabel={`${monthLabel} 독서 달력`}
                    style={[styles.calendar, { transform: [{ translateX }] }]}>
                    <View style={styles.week}>
                        {weekdays.map(day => <Text key={day} style={styles.weekday}>{day}</Text>)}
                    </View>
                    {calendarWeeks(month).map((week, index) => (
                        <View key={index} style={styles.week}>
                            {week.map((day, weekday) => {
                                if (day === null) return <View key={weekday} style={styles.day} />;
                                const value = `${month}-${String(day).padStart(2, '0')}`;
                                const selected = value === selectedDate;
                                const dayBooks = booksByDate.get(value) ?? [];
                                const titles = dayBooks.map(item => bookById.get(item.bookId)?.title ?? '찾을 수 없는 책');
                                const { shown, remaining } = dayCovers(dayBooks);
                                return (
                                    <Pressable key={weekday} accessibilityRole="button"
                                        accessibilityLabel={`${monthNumber}월 ${day}일, ${dayBooks.length > 0
                                            ? `${dayBooks.length}권 읽음: ${titles.join(', ')}` : '독서 기록 없음'}`}
                                        accessibilityState={{ selected }} onPress={() => selectDate(value)}
                                        style={({ pressed }) => [styles.day, selected && styles.selectedDay, pressed && styles.pressed]}>
                                        <Text style={[styles.dayNumber, selected && styles.selectedText]}>{day}</Text>
                                        <DayCovers remaining={remaining} covers={shown.map((item, index) => ({
                                            uri: bookById.get(item.bookId)?.coverUrl ?? null, title: titles[index],
                                        }))} />
                                    </Pressable>
                                );
                            })}
                        </View>
                    ))}
                </Animated.View>
            </View>

            {/* #152 기록/통계 중 한 쪽만 보여 준다. 날짜는 늘 하나가 선택되어 있어 기록 쪽 문구는 "M월 D일 기록"이다. */}
            <View accessibilityRole="tablist" style={styles.segments}>
                <SegmentButton label={`${dateLabel} 기록`} selected={tab === 'records'} onPress={() => setTab('records')} />
                <SegmentButton label={`${monthNumber}월 통계`} selected={tab === 'stats'} onPress={() => setTab('stats')} />
            </View>

            {tab === 'records' ? (
                <View testID="day-records" style={styles.recordCard}>
                    {selectedBooks.length === 0 ? <StateView kind="empty" message="이 날짜에는 독서 기록이 없어요." /> : selectedBooks.map((item, index) => {
                        const book = bookById.get(item.bookId);
                        const title = book?.title ?? '찾을 수 없는 책';
                        const duration = calendarDuration(item.seconds);
                        return (
                            <Pressable key={item.bookId} accessibilityRole="button" accessibilityLabel={`${title}, ${duration}, 책 상세 보기`}
                                accessibilityState={{ disabled: !book }} disabled={!book}
                                onPress={() => router.push({ pathname: '/book/[id]', params: { id: item.bookId } })}
                                style={({ pressed }) => [styles.dayBook, index > 0 && styles.dayBookDivided, pressed && styles.pressed]}>
                                {/* 표지는 장식이므로 보조 기술에서 건너뛰고 책 정보는 줄 라벨로 전달한다. 찾을 수 없는 책은 기본 표지와 '기타'를 쓴다. */}
                                <View testID="day-book-cover" accessible={false} importantForAccessibility="no-hide-descendants">
                                    <BookCover key={book?.coverUrl ?? 'none'} uri={book?.coverUrl ?? null} genre={book?.genre ?? '기타'}
                                        width={DAY_BOOK_COVER_WIDTH} />
                                </View>
                                <View style={styles.dayBookText}>
                                    <Text style={styles.subheading}>{title}</Text>
                                    {book && <Text numberOfLines={1} ellipsizeMode="tail" style={styles.muted}>{book.author}</Text>}
                                </View>
                                <Text style={styles.dayBookDuration}>{duration}</Text>
                            </Pressable>
                        );
                    })}
                </View>
            ) : (
                <MonthlyStatistics title={`${monthNumber}월 독서 통계`} stats={stats} />
            )}
        </Screen>
    );
}

const styles = StyleSheet.create({
    // #152 달력 카드. 이 카드만 화면 좌우 여백을 spacing.xl에서 spacing.sm으로 줄여 가로로 넓히고, 안쪽 좌우 여백 없이
    // 날짜 칸 폭을 넓힌다. 미끄러지는 달력이 카드 밖으로 보이지 않게 자른다.
    calendarCard: { marginHorizontal: spacing.sm - spacing.xl, gap: spacing.sm, paddingVertical: spacing.md, backgroundColor: colors.surface.card, borderWidth: 1,
        borderColor: colors.line.border, borderRadius: radii.card, overflow: 'hidden' },
    // 버튼 hitSlop(위아래 6)까지 줄 안에 들어가도록 줄 높이를 최소 44로 둔다.
    monthNavigation: { minHeight: sizes.minTouch, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingHorizontal: spacing.sm },
    monthHeading: { ...typography.title, color: colors.brand.espresso, flexShrink: 1, textAlign: 'center' },
    monthButton: { width: MONTH_BUTTON_SIZE, height: MONTH_BUTTON_SIZE, borderRadius: MONTH_BUTTON_SIZE / 2,
        alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface.chip },
    subheading: { ...typography.titleSmall, color: colors.brand.espresso },
    muted: { ...typography.bodySmall, color: colors.text.muted },
    calendar: { minWidth: sizes.minTouch * 7, flexGrow: 1 },
    week: { flexDirection: 'row' },
    weekday: { ...typography.label, color: colors.text.muted, textAlign: 'center', flex: 1, minWidth: sizes.minTouch, paddingVertical: spacing.sm },
    // S-60: 위쪽 날짜 숫자, 그 아래 2:3 표지 영역. 위에서부터 쌓아 같은 줄 칸의 표지 위치를 맞춘다.
    day: { flex: 1, flexBasis: 0, minWidth: sizes.minTouch, minHeight: sizes.button, alignItems: 'stretch', justifyContent: 'flex-start', gap: spacing.xs, padding: spacing.xs, borderWidth: 1, borderColor: colors.surface.card, borderRadius: radii.small },
    selectedDay: { backgroundColor: colors.surface.sandSoft, borderColor: colors.brand.espresso },
    selectedText: { fontFamily: fontFamilies.bold },
    dayNumber: { ...typography.label, color: colors.brand.espresso, textAlign: 'center' },
    // #152 알약 모양 전환 버튼. 높이를 고정하지 않아 큰 글자에서는 줄바꿈된다.
    segments: { flexDirection: 'row', gap: spacing.xs, padding: spacing.xs, backgroundColor: colors.surface.chip, borderRadius: radii.pill },
    segment: { flex: 1, flexBasis: 0, minHeight: sizes.minTouch, alignItems: 'center', justifyContent: 'center',
        paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radii.pill },
    segmentSelected: { backgroundColor: colors.brand.espresso },
    segmentText: { ...typography.label, color: colors.brand.espresso, textAlign: 'center' },
    segmentTextSelected: { fontFamily: fontFamilies.bold, color: colors.brand.camel },
    recordCard: { paddingHorizontal: spacing.lg, paddingVertical: spacing.xs, backgroundColor: colors.surface.card, borderWidth: 1,
        borderColor: colors.line.border, borderRadius: radii.card },
    dayBook: { minHeight: sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
    dayBookDivided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line.border },
    dayBookText: { flex: 1, gap: spacing.xs },
    // #152 오른쪽 읽은 시간은 titleSmall(16 medium)이다.
    dayBookDuration: { ...typography.titleSmall, color: colors.brand.espresso, flexShrink: 0, textAlign: 'right' },
    pressed: { opacity: 0.6 },
});
