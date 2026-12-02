import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentProps, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Screen, StateView } from '../components';
import { colors, radii, sizes, spacing, typography } from '../theme';
import { clampHomePage, homePageBooks, homePageCount, homePageOf, readingPercent } from '../domain/homeBooks';
import { lastReadLabel, latestReadBookId, recentReadFirst } from '../domain/homeRecent';
import { formatWeekTime } from '../domain/homeTime';
import type { HomeWeekDay } from '../domain/homeWeek';
import { BookCover } from '../shelf/BookCover';
import { openReadingStart, useFocusedActiveReading } from '../reading/activeReading';
import { ActiveTimerCard } from '../reading/ActiveTimerCard';
import { useHomeNickname } from './useHomeNickname';
import { useHomeRecords } from './useHomeRecords';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];
type ScrollViewRef = ComponentRef<typeof ScrollView>;
/** 화면 폭을 재기 전(테스트 포함)에 쓰는 책 목록 폭 */
const FALLBACK_TRACK = 320;
/** 쪽 넘김 버튼의 보이는 크기. 제목 줄에 들어가도록 작게 그리고, 모자란 터치 영역(44dp)은 hitSlop으로 채운다 */
const PAGER_BUTTON = 32;
const PAGER_SLOP = (sizes.minTouch - PAGER_BUTTON) / 2;
/** #161 S-10: 두 권이 타이머 카드 한 장 높이에 맞도록 표지를 작게 쓴다. */
const COVER_WIDTH = Math.round(sizes.minTouch * 1.15);
/** #171 S-10: 책 등록 줄의 최소 높이(약 56). 글자를 키우면 따라서 높아진다. */
const ADD_ROW_HEIGHT = sizes.minTouch + spacing.md;
/** #171 S-10: 책 등록 줄 왼쪽 + 동그라미 지름 */
const ADD_ICON = spacing.xxl;

/** #161 S-10: 이번 주 7일 칸. 읽은 날은 진한 칸 + 체크, 오늘은 테두리로 표시해 색만으로 구분하지 않는다. */
function WeekStrip({ week }: { week: readonly HomeWeekDay[] }) {
    return <View style={styles.week}>
        {week.map(day => {
            const state = day.read ? '읽은 날' : day.future ? '아직 오지 않은 날' : '읽지 않은 날';
            return <View key={day.date} accessible accessibilityLabel={`${day.label}요일, ${state}${day.today ? ', 오늘' : ''}`} style={styles.day}>
                <View style={[styles.dayBox, day.read && styles.dayRead, day.today && styles.dayToday]}>
                    {day.read && <MaterialCommunityIcons name="check" size={sizes.icon * 0.75} color={colors.surface.paper} accessible={false} />}
                </View>
                <Text style={[styles.dayLabel, day.today && styles.dayLabelToday]}>{day.label}</Text>
            </View>;
        })}
    </View>;
}

/** #161 S-10: 아래 큰 버튼. 앱의 다른 주 버튼(PrimaryButton)과 같은 색·모양에 아이콘만 더했다. */
function MainAction({ label, accessibilityLabel, icon, onPress }: {
    label: string; accessibilityLabel?: string; icon: IconName; onPress: () => void;
}) {
    return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} onPress={onPress}
        style={({ pressed }) => [styles.main, pressed && styles.actionPressed]}>
        <MaterialCommunityIcons name={icon} size={sizes.icon * 0.8} color={colors.brand.camel} accessible={false} />
        <Text numberOfLines={1} style={styles.mainLabel}>{label}</Text>
    </Pressable>;
}

/**
 * #171 S-10: 책 등록 줄. 나의 독서 카드와 읽는 중인 책 사이에 얇은 점선 한 줄로 둔다.
 * '· 바코드로 추가'는 한 줄에 다 들어가지 않으면(좁은 화면·큰 글자) 숨기고, '책 등록하기'는 줄여 자르지 않는다.
 */
function AddRow({ onPress }: { onPress: () => void }) {
    const [showHint, setShowHint] = useState(true);
    const width = useRef(0);
    return <Pressable accessibilityRole="button" accessibilityLabel="책 등록하기" accessibilityHint="바코드로 읽는 중인 책이나 읽고 싶은 책을 추가해요"
        onPress={onPress} style={({ pressed }) => [styles.addRow, pressed && styles.actionPressed]}>
        <View style={styles.addIcon}>
            <MaterialCommunityIcons name="plus" size={sizes.icon * 0.75} color={colors.brand.espresso} accessible={false} />
        </View>
        {/* 폭이 바뀌면 다시 넣어 보고, 두 줄이 되면 보조 문구를 뺀다. */}
        <View style={styles.addText} onLayout={event => {
            const next = Math.round(event.nativeEvent.layout.width);
            if (next !== width.current) { width.current = next; setShowHint(true); }
        }}>
            <Text style={styles.addLabel} onTextLayout={event => { if (showHint && event.nativeEvent.lines.length > 1) setShowHint(false); }}>
                책 등록하기
                {showHint && <Text style={styles.addHint}> · 바코드로 추가</Text>}
            </Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={sizes.icon * 0.8} color={colors.text.muted} accessible={false} />
    </Pressable>;
}

export function HomeView() {
    const router = useRouter();
    const nickname = useHomeNickname();
    const { records, streak, weekSeconds, week, today, retry } = useHomeRecords();
    const activeReading = useFocusedActiveReading();
    const [selectedId, setSelectedId] = useState<string>();
    const [page, setPage] = useState<number>();

    // #166: 마지막으로 읽은 책부터(그다음은 읽은 적 없는 책을 최근 등록순으로) 둔다. 첫 책이 '최근에 읽은 책'이다.
    const items = records.kind === 'ready'
        ? recentReadFirst(records.books.filter(book => !book.deleted && book.status === 'READING'), records.sessions) : [];
    const readingBooks = items.map(item => item.book);
    // #166: '최근에 읽음'은 모든 책 중 가장 최근에 읽은 한 권에만 붙인다. 그 책을 완독하면 표시가 사라졌다가, 다른 책을 새로 읽으면 다시 붙는다.
    const latestId = records.kind === 'ready' ? latestReadBookId(records.sessions, records.books) : null;
    const count = readingBooks.length;
    // S-10: 처음에는 첫 책(최근에 읽은 책)이 골라져 있고, 고른 책이 없어지면(삭제·완독 등) 남은 첫 책을 고른다.
    const selected = readingBooks.find(book => book.id === selectedId) ?? readingBooks[0];
    // #166 S-10: 책을 두 권씩 나눠 쪽을 만든다. 처음에는 고른 책이 있는 쪽, 넘긴 뒤에는 넘긴 쪽을 보여 준다.
    const pageCount = homePageCount(count);
    const selectedIndex = readingBooks.findIndex(book => book.id === selected?.id);
    const currentPage = clampHomePage(page ?? homePageOf(selectedIndex), count);
    const pages = Array.from({ length: pageCount }, (_, index) => homePageBooks(items, index));
    const [trackWidth, setTrackWidth] = useState(FALLBACK_TRACK);
    const pager = useRef<ScrollViewRef>(null);
    // #161: 쪽이 바뀌면(버튼·고른 책이 사라짐 등) 가로 목록도 그 쪽으로 옮긴다. 손으로 넘겼을 때는 이미 그 자리라 움직이지 않는다.
    useEffect(() => {
        pager.current?.scrollTo({ x: currentPage * trackWidth, animated: true });
    }, [currentPage, trackWidth]);

    const openAdd = () => router.push('/book-add');
    const greeting = `${nickname ? `${nickname}님, ` : ''}오늘도 한 페이지 읽어 볼까요?`;
    const isFirst = currentPage === 0;
    const isLast = currentPage === pageCount - 1;
    const showPager = !activeReading && pageCount > 1;

    let primary: { label: string; accessibilityLabel?: string; icon: IconName; onPress: () => void } | null = null;
    if (activeReading) {
        const finished = activeReading.status === 'finished';
        primary = { label: finished ? '기록 저장하기' : '이어서 읽기', icon: finished ? 'content-save-outline' : 'play', onPress: activeReading.open };
    } else if (selected) {
        primary = {
            label: '독서 시작하기', accessibilityLabel: `${selected.title} 독서 시작하기`, icon: 'play',
            onPress: () => { void openReadingStart(selected.id); },
        };
    }

    return (
        <Screen title="홈">
            {/* #161 S-10: 인사 + 연속 독서(주인공) + 이번 주 시간(알약) + 이번 주 7일 칸을 흰 카드 하나에 둔다(마이 S-80과 같은 카드 모양). */}
            <View style={styles.summary}>
                <Text style={styles.greeting}>{greeting}</Text>
                {records.kind === 'ready' ? <>
                    <View style={styles.summaryRow}>
                        <View accessible accessibilityLabel={`연속 독서 ${streak}일`} style={styles.streak}>
                            <MaterialCommunityIcons testID="home-streak-icon" name="fire" size={sizes.icon * 1.1} color={colors.brand.camel} accessible={false} />
                            <Text style={styles.streakValue}>{streak}일</Text>
                            <Text style={styles.streakLabel}>연속 독서</Text>
                        </View>
                        <View accessible accessibilityLabel={`이번 주 읽은 시간 ${formatWeekTime(weekSeconds)}`} style={styles.weekPill}>
                            <MaterialCommunityIcons name="clock-outline" size={sizes.icon * 0.6} color={colors.text.muted} accessible={false} />
                            <Text style={styles.weekPillText}>이번 주</Text>
                            <Text style={[styles.weekPillText, styles.weekPillValue]}>{formatWeekTime(weekSeconds)}</Text>
                        </View>
                    </View>
                    <WeekStrip week={week} />
                </> : <StateView kind={records.kind} message={records.kind === 'loading' ? '독서 기록을 불러오고 있어요.' : '독서 기록을 불러오지 못했어요.'} onRetry={records.kind === 'error' ? retry : undefined} />}
            </View>

            {/* #171: 책 등록은 나의 독서 카드와 읽는 중인 책 사이에 둔다(간격은 Screen의 섹션 간격 그대로).
                기록을 불러오는 중이거나 오류여도 등록은 할 수 있다. 타이머 중에는 숨긴다(#161). */}
            {!activeReading && <AddRow onPress={openAdd} />}

            <View style={styles.section}>
                <View style={styles.sectionHeader}>
                    <Text accessibilityRole="header" style={styles.heading}>{activeReading ? '지금 읽는 중' : '읽는 중인 책'}</Text>
                    {showPager && <View style={styles.pager}>
                        <Pressable accessibilityRole="button" accessibilityLabel="이전 페이지" accessibilityState={{ disabled: isFirst }}
                            disabled={isFirst} hitSlop={PAGER_SLOP} onPress={() => setPage(currentPage - 1)}
                            style={({ pressed }) => [styles.pageButton, isFirst && styles.pageDisabled, pressed && styles.pagePressed]}>
                            <MaterialCommunityIcons name="chevron-left" size={sizes.icon * 0.8} color={colors.brand.espresso} accessible={false} />
                        </Pressable>
                        <Text accessibilityLabel={`읽는 중인 책 ${pageCount}페이지 중 ${currentPage + 1}페이지`} style={styles.pageText}>{`${currentPage + 1} / ${pageCount}`}</Text>
                        <Pressable accessibilityRole="button" accessibilityLabel="다음 페이지" accessibilityState={{ disabled: isLast }}
                            disabled={isLast} hitSlop={PAGER_SLOP} onPress={() => setPage(currentPage + 1)}
                            style={({ pressed }) => [styles.pageButton, isLast && styles.pageDisabled, pressed && styles.pagePressed]}>
                            <MaterialCommunityIcons name="chevron-right" size={sizes.icon * 0.8} color={colors.brand.espresso} accessible={false} />
                        </Pressable>
                    </View>}
                </View>

                {/* #150: 타이머가 진행 중이면 읽는 중인 책 카드 대신 진행 중 타이머 카드를 보인다. */}
                {/* #161: 읽는 동안에는 타이머 카드와 "이어서 읽기"만 둔다(책 등록 칸도 숨김). */}
                {activeReading ? <ActiveTimerCard reading={activeReading} /> : records.kind !== 'ready' ? null : (
                    count === 0 ? (
                        <StateView kind="empty" message={records.books.length === 0 ? '아직 등록한 책이 없어요. 첫 책을 등록해 주세요.' : '읽는 중인 책이 없어요. 읽을 책을 등록해 주세요.'} />
                    ) : (
                        // #161 S-10: 평소에는 한 쪽에 두 권을 보여 주고 눌러서 고른다(고른 책은 진한 테두리).
                        // 두 장의 높이가 타이머 카드 한 장과 비슷해, 타이머를 켜고 꺼도 아래 버튼 위치가 거의 그대로다.
                        // #161: 쪽마다 가로로 이어 붙여 옆으로 밀어서(스와이프) 넘길 수 있다. 버튼(‹ ›)으로도 넘긴다.
                        // 지금 쪽이 아닌 쪽은 스크린리더에서 숨겨, 스크린리더는 버튼으로 쪽을 넘긴다.
                        <View onLayout={event => { const width = event.nativeEvent.layout.width; if (width > 0) setTrackWidth(width); }}>
                            <ScrollView ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
                                onMomentumScrollEnd={event => {
                                    const next = clampHomePage(Math.round(event.nativeEvent.contentOffset.x / trackWidth), count);
                                    if (next !== currentPage) setPage(next);
                                }}>
                                {pages.map((pageItems, index) => {
                                    const hidden = index !== currentPage;
                                    return <View key={index} accessibilityRole={hidden ? undefined : 'radiogroup'} accessibilityLabel={hidden ? undefined : '독서를 시작할 책 선택'}
                                        accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
                                        style={[styles.cards, { width: trackWidth }]}>
                                    {pageItems.map(item => {
                                        const { book } = item;
                                        const checked = book.id === selected?.id;
                                        // #166: 가장 최근에 읽은 책(읽는 중일 때만 목록 맨 앞에 있다)에 '최근에 읽음 · 언제'를 붙인다.
                                        const recentLabel = book.id === latestId && item.lastDate ? `최근에 읽음 · ${lastReadLabel(item.lastDate, today)}` : null;
                                        const percent = readingPercent(book.currentPage, book.totalPages);
                                        return (
                                            <View key={book.id} style={[styles.card, checked && styles.cardSelected]}>
                                                <Pressable accessible={false} onPress={() => setSelectedId(book.id)} style={({ pressed }) => pressed && styles.cardPressed}>
                                                    <BookCover key={book.coverUrl ?? 'none'} uri={book.coverUrl} genre={book.genre} width={COVER_WIDTH} />
                                                </Pressable>
                                                <View style={styles.cardInfo}>
                                                    <Pressable accessibilityRole="radio" accessibilityLabel={`${book.title}, ${book.author}${recentLabel ? `, ${recentLabel}` : ''}`} accessibilityState={{ checked }}
                                                        onPress={() => setSelectedId(book.id)} style={({ pressed }) => [styles.cardChoice, pressed && styles.cardPressed]}>
                                                        {recentLabel && <View style={styles.recentBadge}>
                                                            <MaterialCommunityIcons name="history" size={sizes.icon * 0.55} color={colors.brand.espresso} accessible={false} />
                                                            <Text numberOfLines={1} style={styles.recentBadgeText}>{recentLabel}</Text>
                                                        </View>}
                                                        <Text numberOfLines={1} style={styles.bookTitle}>{book.title}</Text>
                                                        <Text numberOfLines={1} style={styles.bookAuthor}>{book.author}</Text>
                                                    </Pressable>
                                                    <View accessible accessibilityRole="progressbar" accessibilityLabel="독서 진행"
                                                        accessibilityValue={{ min: 0, max: 100, now: percent, text: `${percent}%, ${book.currentPage} / ${book.totalPages}쪽` }}
                                                        style={styles.progress}>
                                                        <View style={styles.progressText}>
                                                            <Text style={styles.percent}>{`${percent}%`}</Text>
                                                            <Text style={styles.pages}>{`${book.currentPage} / ${book.totalPages}쪽`}</Text>
                                                        </View>
                                                        <View style={styles.track}>
                                                            <View style={[styles.fill, { width: `${percent}%` as const }]} />
                                                        </View>
                                                    </View>
                                                </View>
                                            </View>
                                        );
                                    })}
                                    </View>;
                                })}
                            </ScrollView>
                        </View>
                    )
                )}

                {/* 아래 큰 버튼은 독서 시작(또는 이어서 읽기·기록 저장) 하나만 둔다. */}
                {primary && <MainAction {...primary} />}
            </View>

        </Screen>
    );
}

const styles = StyleSheet.create({
    // 한 화면에 버튼 줄까지 들어오도록 카드 안쪽 여백과 간격을 조금씩 줄였다.
    summary: { backgroundColor: colors.surface.card, borderRadius: radii.card, borderWidth: 1, borderColor: colors.line.border, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, gap: spacing.sm },
    greeting: { ...typography.bodySmall, color: colors.text.muted },
    summaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.sm },
    streak: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    streakValue: { ...typography.heading, color: colors.brand.espresso, fontVariant: ['tabular-nums'] },
    streakLabel: { ...typography.bodySmall, color: colors.text.muted, marginLeft: spacing.xs },
    weekPill: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radii.pill, backgroundColor: colors.surface.sandSoft },
    weekPillText: { ...typography.caption, color: colors.text.muted },
    weekPillValue: { color: colors.brand.espresso, fontVariant: ['tabular-nums'] },
    week: { flexDirection: 'row', gap: spacing.xs },
    day: { flex: 1, alignItems: 'center', gap: spacing.xs },
    dayBox: { alignSelf: 'stretch', height: spacing.xl + spacing.xs, borderRadius: radii.button / 1.5, backgroundColor: colors.surface.sandSoft, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'transparent' },
    dayRead: { backgroundColor: colors.text.muted },
    dayToday: { borderColor: colors.brand.espresso },
    dayLabel: { ...typography.caption, color: colors.text.muted },
    dayLabelToday: { color: colors.brand.espresso, fontFamily: typography.heading.fontFamily },
    section: { gap: spacing.sm },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: sizes.minTouch },
    heading: { ...typography.title, color: colors.brand.espresso },
    pager: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    pageButton: { width: PAGER_BUTTON, height: PAGER_BUTTON, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill, backgroundColor: colors.surface.chip },
    pageDisabled: { opacity: 0.4 },
    pagePressed: { opacity: 0.6 },
    pageText: { ...typography.label, color: colors.text.muted, fontVariant: ['tabular-nums'], minWidth: spacing.xxl + spacing.sm, textAlign: 'center' },
    cards: { gap: spacing.sm },
    // 고르면 테두리 색만 바뀌고 두께는 같아서 카드 크기가 흔들리지 않는다.
    card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, backgroundColor: colors.surface.card, borderRadius: radii.card, borderWidth: 1.5, borderColor: colors.line.border },
    cardSelected: { borderColor: colors.brand.espresso },
    cardInfo: { flex: 1, minWidth: 0, gap: spacing.xs },
    cardChoice: { minHeight: sizes.minTouch, justifyContent: 'center', gap: 2 },
    cardPressed: { opacity: 0.6 },
    bookTitle: { ...typography.titleSmall, color: colors.brand.espresso },
    bookAuthor: { ...typography.bodySmall, color: colors.text.muted },
    progress: { gap: spacing.xs },
    progressText: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm },
    percent: { ...typography.label, color: colors.brand.espresso, fontVariant: ['tabular-nums'] },
    pages: { ...typography.caption, color: colors.text.muted, fontVariant: ['tabular-nums'] },
    track: { height: spacing.xs + 2, borderRadius: radii.pill, backgroundColor: colors.surface.sandSoft, overflow: 'hidden' },
    fill: { height: '100%', borderRadius: radii.pill, backgroundColor: colors.text.muted },
    main: { minHeight: sizes.button, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, borderRadius: radii.button, backgroundColor: colors.brand.espresso },
    mainLabel: { ...typography.label, color: colors.brand.camel },
    // #171 배경 없이 점선 테두리만 둔 얇은 한 줄. 높이는 최소값이라 큰 글자에서는 늘어난다.
    addRow: { minHeight: ADD_ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs,
        borderRadius: radii.card, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.brand.sand },
    addIcon: { width: ADD_ICON, height: ADD_ICON, borderRadius: ADD_ICON / 2, backgroundColor: colors.surface.chip, alignItems: 'center', justifyContent: 'center' },
    addText: { flex: 1, minWidth: 0 },
    addLabel: { ...typography.label, color: colors.brand.espresso },
    addHint: { ...typography.caption, color: colors.text.muted },
    // #166 가장 최근에 읽은 책의 '최근에 읽음 · 언제' 표시(아이콘 + 글자라 색만으로 구분하지 않는다)
    recentBadge: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start', paddingHorizontal: spacing.sm, paddingVertical: 1,
        borderRadius: radii.pill, backgroundColor: colors.surface.sandSoft },
    recentBadgeText: { ...typography.caption, color: colors.brand.espresso },
    actionPressed: { opacity: 0.6 },
});
