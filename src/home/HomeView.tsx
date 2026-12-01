import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentProps, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Screen, StateView } from '../components';
import { colors, radii, sizes, spacing, typography } from '../theme';
import { clampHomePage, homePageBooks, homePageCount, homePageOf, newestFirst, readingPercent } from '../domain/homeBooks';
import { lastReadLabel, recentReading } from '../domain/homeRecent';
import { formatWeekTime } from '../domain/homeTime';
import type { HomeWeekDay } from '../domain/homeWeek';
import type { BookRecord } from '../db/schema';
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
/** 책 카드 높이(표지 + 위아래 여백 + 테두리). 책 등록 빈 칸도 같은 높이로 그린다. */
const CARD_HEIGHT = Math.round(COVER_WIDTH * 1.5) + spacing.sm * 2 + 3;
const RECENT_COVER_WIDTH = Math.round(sizes.minTouch * 0.8);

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
 * #161 S-10: 책 등록 빈 칸. 읽는 중인 책 첫 쪽의 첫 칸은 늘 이 칸이다(그다음 쪽부터는 책 카드 두 장씩).
 * 책 카드와 같은 높이의 점선 칸이고, 표지 자리에 + 가 있어 책장의 빈 자리를 채우는 느낌을 준다.
 */
function AddSlot({ onPress }: { onPress: () => void }) {
    return <Pressable accessibilityRole="button" accessibilityLabel="책 등록하기" onPress={onPress}
        style={({ pressed }) => [styles.addSlot, pressed && styles.actionPressed]}>
        <View style={styles.addCover}>
            <MaterialCommunityIcons name="plus" size={sizes.icon} color={colors.brand.espresso} accessible={false} />
        </View>
        <View style={styles.addText}>
            <Text style={styles.addLabel}>책 등록하기</Text>
            <Text numberOfLines={1} style={styles.addHint}>바코드로 찍어서 추가해요</Text>
        </View>
    </Pressable>;
}

type ListItem = { kind: 'add' } | { kind: 'book'; book: BookRecord };

export function HomeView() {
    const router = useRouter();
    const nickname = useHomeNickname();
    const { records, streak, weekSeconds, week, today, retry } = useHomeRecords();
    const activeReading = useFocusedActiveReading();
    const [selectedId, setSelectedId] = useState<string>();
    const [page, setPage] = useState<number>();

    // #161: 최근에 등록한 책이 앞쪽 페이지에 오도록 등록 시각 최신순으로 둔다.
    const readingBooks = records.kind === 'ready' ? newestFirst(records.books.filter(book => book.status === 'READING')) : [];
    const count = readingBooks.length;
    // S-10: 고른 책이 없어지면(삭제·완독 등) 남은 첫 책을 고른다.
    const selected = readingBooks.find(book => book.id === selectedId) ?? readingBooks[0];
    // #161 S-10: 첫 칸은 늘 책 등록 빈 칸이고 그 뒤로 책을 두 칸씩 나눠 쪽을 만든다(첫 쪽: 빈 칸 + 책 1권, 그다음 쪽: 책 2권씩).
    // 처음에는 고른 책이 있는 쪽, 넘긴 뒤에는 넘긴 쪽을 보여 준다.
    const items: ListItem[] = [{ kind: 'add' }, ...readingBooks.map(book => ({ kind: 'book' as const, book }))];
    const pageCount = homePageCount(items.length);
    const selectedIndex = readingBooks.findIndex(book => book.id === selected?.id);
    const currentPage = clampHomePage(page ?? homePageOf(selectedIndex < 0 ? 0 : selectedIndex + 1), items.length);
    const pages = Array.from({ length: pageCount }, (_, index) => homePageBooks(items, index));
    const [trackWidth, setTrackWidth] = useState(FALLBACK_TRACK);
    const pager = useRef<ScrollViewRef>(null);
    // #161: 쪽이 바뀌면(버튼·고른 책이 사라짐 등) 가로 목록도 그 쪽으로 옮긴다. 손으로 넘겼을 때는 이미 그 자리라 움직이지 않는다.
    useEffect(() => {
        pager.current?.scrollTo({ x: currentPage * trackWidth, animated: true });
    }, [currentPage, trackWidth]);

    // #161 S-10: 기록이 가장 늦게 끝난 읽는 중 책. 타이머가 켜져 있으면(읽는 중) 보여 주지 않는다.
    const recent = records.kind === 'ready' && !activeReading ? recentReading(records.sessions, records.books) : null;
    const recentBook = recent ? readingBooks.find(book => book.id === recent.bookId) : undefined;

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

            {/* #161 S-10: 최근에 읽은 책(요약 카드 바로 아래). 누르면 바로 그 책으로 독서를 시작한다(타이머가 켜져 있으면 openReadingStart가 한 번에 한 권만 잴 수 있다고 알린다). */}
            {recent && recentBook && <View style={styles.section}>
                <Text accessibilityRole="header" style={styles.heading}>최근에 읽은 책</Text>
                <Pressable accessibilityRole="button"
                    accessibilityLabel={`${recentBook.title}, ${lastReadLabel(recent.lastDate, today)} 읽음, ${recentBook.currentPage}쪽까지, 이어서 독서 시작하기`}
                    onPress={() => { void openReadingStart(recentBook.id); }}
                    style={({ pressed }) => [styles.recent, pressed && styles.cardPressed]}>
                    <BookCover key={recentBook.coverUrl ?? 'none'} uri={recentBook.coverUrl} genre={recentBook.genre} width={RECENT_COVER_WIDTH} />
                    <View style={styles.recentInfo}>
                        <Text numberOfLines={1} style={styles.bookTitle}>{recentBook.title}</Text>
                        <Text numberOfLines={1} style={styles.bookAuthor}>{`${lastReadLabel(recent.lastDate, today)} · ${recentBook.currentPage}쪽까지`}</Text>
                    </View>
                    <View style={styles.recentPlay}>
                        <MaterialCommunityIcons name="play" size={sizes.icon} color={colors.brand.camel} accessible={false} />
                    </View>
                </Pressable>
            </View>}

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
                {/* #161: 읽는 동안에는 책 등록 칸과 최근에 읽은 책을 숨기고 타이머 카드와 "이어서 읽기"만 둔다. */}
                {activeReading ? <ActiveTimerCard reading={activeReading} /> : records.kind !== 'ready' ? (
                    // 기록을 불러오는 중이거나 오류여도 책 등록은 할 수 있게 빈 칸은 보여 준다.
                    <AddSlot onPress={openAdd} />
                ) : (
                    count === 0 ? <>
                        <AddSlot onPress={openAdd} />
                        <StateView kind="empty" message={records.books.length === 0 ? '아직 등록한 책이 없어요. 첫 책을 등록해 주세요.' : '읽는 중인 책이 없어요. 읽을 책을 등록해 주세요.'} />
                    </> : (
                        // #161 S-10: 평소에는 한 쪽에 두 권을 보여 주고 눌러서 고른다(고른 책은 진한 테두리).
                        // 두 장의 높이가 타이머 카드 한 장과 비슷해, 타이머를 켜고 꺼도 아래 버튼 위치가 거의 그대로다.
                        // #161: 쪽마다 가로로 이어 붙여 옆으로 밀어서(스와이프) 넘길 수 있다. 버튼(‹ ›)으로도 넘긴다.
                        // 지금 쪽이 아닌 쪽은 스크린리더에서 숨겨, 스크린리더는 버튼으로 쪽을 넘긴다.
                        <View onLayout={event => { const width = event.nativeEvent.layout.width; if (width > 0) setTrackWidth(width); }}>
                            <ScrollView ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
                                onMomentumScrollEnd={event => {
                                    const next = clampHomePage(Math.round(event.nativeEvent.contentOffset.x / trackWidth), items.length);
                                    if (next !== currentPage) setPage(next);
                                }}>
                                {pages.map((pageItems, index) => {
                                    const hidden = index !== currentPage;
                                    return <View key={index} accessibilityRole={hidden ? undefined : 'radiogroup'} accessibilityLabel={hidden ? undefined : '독서를 시작할 책 선택'}
                                        accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
                                        style={[styles.cards, { width: trackWidth }]}>
                                    {pageItems.map(item => {
                                        if (item.kind === 'add') return <AddSlot key="add" onPress={openAdd} />;
                                        const { book } = item;
                                        const checked = book.id === selected?.id;
                                        const percent = readingPercent(book.currentPage, book.totalPages);
                                        return (
                                            <View key={book.id} style={[styles.card, checked && styles.cardSelected]}>
                                                <Pressable accessible={false} onPress={() => setSelectedId(book.id)} style={({ pressed }) => pressed && styles.cardPressed}>
                                                    <BookCover key={book.coverUrl ?? 'none'} uri={book.coverUrl} genre={book.genre} width={COVER_WIDTH} />
                                                </Pressable>
                                                <View style={styles.cardInfo}>
                                                    <Pressable accessibilityRole="radio" accessibilityLabel={`${book.title}, ${book.author}`} accessibilityState={{ checked }}
                                                        onPress={() => setSelectedId(book.id)} style={({ pressed }) => [styles.cardChoice, pressed && styles.cardPressed]}>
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

                {/* 책 등록은 위 빈 칸이 맡으므로, 아래 큰 버튼은 독서 시작(또는 이어서 읽기) 하나만 둔다. */}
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
    addSlot: { height: CARD_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, borderRadius: radii.card, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.brand.sand, backgroundColor: colors.surface.paper },
    addCover: { width: COVER_WIDTH, height: Math.round(COVER_WIDTH * 1.5), borderRadius: radii.small, backgroundColor: colors.surface.sandSoft, alignItems: 'center', justifyContent: 'center' },
    addText: { flex: 1, minWidth: 0, gap: 2 },
    addLabel: { ...typography.label, color: colors.brand.espresso },
    addHint: { ...typography.caption, color: colors.text.muted },
    recent: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, backgroundColor: colors.surface.sandSoft, borderRadius: radii.card },
    recentInfo: { flex: 1, minWidth: 0, gap: 2 },
    recentPlay: { width: sizes.minTouch, height: sizes.minTouch, borderRadius: radii.pill, backgroundColor: colors.brand.espresso, alignItems: 'center', justifyContent: 'center' },
    actionPressed: { opacity: 0.6 },
});
