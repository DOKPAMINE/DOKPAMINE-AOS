import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Image, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Screen, StateView } from '../../src/components';
import type { Genre } from '../../src/domain/pageRules';
import { countShelfGenres, countShelfStatuses, filterShelfBooks, filterShelfGenre, groupShelfBooks, type ShelfStatus } from '../../src/domain/shelfRules';
import type { BookRecord } from '../../src/db/schema';
import { searchShelfBooks } from '../../src/domain/shelfSearch';
import { isSpineImageRatio, packShelfRows, shelfPageCount, shelfRowWidth, shelfSlot, spineHeightScale, spineThicknessScale, type ShelfPlacement } from '../../src/domain/spineRules';
import { BookCover } from '../../src/shelf/BookCover';
import { bookStatusIcons, bookStatusLabels } from '../../src/shelf/BookStatus';
import { useShelfRepository } from '../../src/shelf/useShelfRepository';
import { shelfStyles } from '../../src/shelf/styles';
import { colors, radii, sizes, spacing, typography } from '../../src/theme';
import bookcase from '../../assets/shelf/bookcase.jpg';

const FILTERS: readonly ShelfStatus[] = ['READING', 'DONE', 'WANT'];
const emptyFilterMessages: Record<ShelfStatus, string> = {
    READING: '읽는 중인 책이 없어요.',
    DONE: '아직 완독한 책이 없어요.',
    WANT: '읽고 싶은 책이 없어요.',
};
const spineInk: Record<ShelfStatus, string> = {
    READING: colors.surface.paper,
    DONE: colors.surface.paper,
    WANT: colors.brand.espresso,
};
const SPINE_LINE = typography.caption.lineHeight ?? 15;

/** S-30: 책등에는 제목을 한 글자씩 세로로 쓰고, 책등 높이에 들어가는 글자 수를 넘으면 말줄임표로 줄인다. */
function spineTitle(title: string, height: number) {
    const max = Math.max(2, Math.floor((height - spacing.sm * 2) / SPINE_LINE));
    const chars = Array.from(title.replace(/\s+/g, ''));
    return (chars.length > max ? [...chars.slice(0, max - 1), '…'] : chars).join('\n');
}

// S-30: 책장 사진(원본 1026×1437px) 한 장에 선반 칸이 3개 있다. 숫자는 모두 원본 픽셀이다.
// left·right: 책을 꽂을 수 있는 가로 범위, floors: 칸마다 책이 서는 바닥 높이, spine: 가장 큰 책등 높이.
const CASE_SOURCE = { width: 1026, height: 1437, left: 44, right: 982, floors: [470, 928, 1386], spine: 370 } as const;
/** 기본 책등 두께와 사진 책등 폭의 범위(가장 큰 책등 높이에 대한 비율) */
const SPINE_THICKNESS = 0.16;
const SPINE_IMAGE_MIN = 0.1;
const SPINE_IMAGE_MAX = 0.35;
/** 화면 폭을 재기 전(테스트 포함)에 쓰는 책장 자리 크기 */
const FALLBACK_AREA = { width: 320, height: 480 };
/** 쪽 넘김 버튼의 보이는 크기. 제목 줄에 들어가도록 작게 그리고, 모자란 터치 영역(44dp)은 hitSlop으로 채운다 */
const PAGER_BUTTON = 32;
const PAGER_SLOP = (sizes.minTouch - PAGER_BUTTON) / 2;
/** 검색 결과 목록을 띄우는 높이: 화면 위 여백 + 제목 줄(44dp) 바로 아래 */
const RESULTS_TOP = spacing.md + sizes.minTouch + spacing.xs;
/** 책장 사진을 원래 비율에서 위아래로 늘리거나 줄일 수 있는 범위 */
const CASE_STRETCH = { min: 0.9, max: 1.45 } as const;
/** 책장 폭: 화면 폭의 이만큼 쓴다. 이 값을 바꿔도 책장 높이는 바뀌지 않는다 */
const CASE_WIDTH = 1;
/** 책장 높이를 정할 때 기준으로 삼는 폭(화면 폭 대비). 높이는 이 값과 CASE_STRETCH로만 정한다 */
const CASE_HEIGHT_BASE = 0.9;

/** S-30: 책등 이미지 비율대로 폭을 정하되 너무 얇거나 두껍지 않게 제한한다. */
function spineImageWidth(ratio: number | undefined, height: number, spineMax: number) {
    if (ratio === undefined || !Number.isFinite(ratio) || ratio <= 0) return Math.round(spineMax * SPINE_THICKNESS);
    return Math.min(Math.round(spineMax * SPINE_IMAGE_MAX), Math.max(Math.round(spineMax * SPINE_IMAGE_MIN), Math.round(height * ratio)));
}

type SpineProps = {
    book: BookRecord;
    image: boolean;
    width: number;
    height: number;
    placement: ShelfPlacement;
    /** 책장 묶음 안에서 책등 왼쪽 위 위치(dp). 숨긴 책은 null */
    position: { left: number; top: number } | null;
    hidden: boolean;
    onRatio: (ratio: number) => void;
    onFail: () => void;
};

/** S-30: 책등 이미지가 있으면 실제 책등을, 없거나 불러오지 못하면 색 책등과 세로 제목을 보여 준다. */
function ShelfSpine({ book, image, width, height, placement, position, hidden, onRatio, onFail }: SpineProps) {
    const label = `${book.title}, ${book.author}, ${bookStatusLabels[book.status]}, 책 상세 보기`;
    const open = () => router.push({ pathname: '/book/[id]', params: { id: book.id } });
    // 접근성: 보이는 크기는 책등만큼, 모자란 터치 영역(44dp)은 hitSlop으로 채운다.
    const slopX = Math.max(0, (sizes.minTouch - width) / 2);
    const slopY = Math.max(0, (sizes.minTouch - height) / 2);
    // S-30: 기운 책은 바닥에 닿은 아래 모서리를 축으로 돌려서 공중에 뜨지 않게 한다.
    const lean = placement.angle === 0 ? null : {
        transform: [{ rotate: `${placement.angle}deg` }],
        transformOrigin: placement.origin === 'right' ? 'right bottom' : 'left bottom',
    };
    const frame = { width, height, ...(position ?? {}) };
    return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={open}
        hitSlop={{ left: slopX, right: slopX, top: slopY, bottom: slopY }}
        accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
        disabled={hidden} pointerEvents={hidden ? 'none' : 'auto'}
        style={({ pressed }) => [styles.spineBase, styles.spinePlaced, frame, lean, hidden && styles.hiddenSpine, !image && [styles.spine, spineBackground[book.status]], pressed && shelfStyles.pressed]}>
        {image
            ? <Image testID={`spine-image-${book.id}`} source={{ uri: book.sideCoverUrl ?? undefined }} accessible={false} resizeMode="stretch" fadeDuration={0}
                onLoad={event => { const { width: w, height: h } = event.nativeEvent.source; if (w > 0 && h > 0) onRatio(w / h); }}
                onError={onFail} style={{ width, height }} />
            : <Text style={[styles.spineTitle, { color: spineInk[book.status] }]}>{spineTitle(book.title, height)}</Text>}
        <View pointerEvents="none" style={styles.spineShade} />
    </Pressable>;
}

// S-30: 책등 사진 비율과 실패 여부를 사진 주소별로 기억한다.
// 필터를 바꿔 책장이 다시 그려져도 처음부터 다시 재지 않아서, 책 두께가 한 번 바뀌며 출렁이지 않는다.
const spineRatios = new Map<string, number>();
const spineFailures = new Set<string>();

const HIDDEN_PLACEMENT = { angle: 0, origin: 'right', marginLeft: 0 } as const;
/** 마지막 층이 아닌 층에서 남는 폭을 책 사이에 나눠 줄 때, 한 틈에 더하는 최대 폭 */
const MAX_EXTRA_GAP = spacing.xs / 2;

type ShelfCaseProps = {
    books: readonly BookRecord[];
    visibleIds: ReadonlySet<string>;
    /** 책장과 쪽 넘김 버튼이 들어갈 자리 크기(dp) */
    area: { width: number; height: number };
    /** 필터가 바뀌면 첫 쪽으로 돌아가기 위한 값 */
    resetKey: string;
    /** 가로로 넘기는 책장. 제목 줄의 쪽 넘김 버튼이 이걸로 넘긴다 */
    scroll: RefObject<ScrollViewRef | null>;
    /** 손으로 넘겨서 쪽이 바뀌었을 때 */
    onPage: (page: number) => void;
    /** 지금 넘길 수 있는 쪽 수가 바뀌었을 때 */
    onPages: (pages: number) => void;
};

/**
 * S-30: 책장 한 쪽 크기. 폭은 화면 폭의 CASE_WIDTH만큼, 높이는 남은 자리만큼 쓴다.
 * 사진이 너무 찌그러지지 않게 원래 비율에서 위아래로 CASE_STRETCH 범위까지만 늘리거나 줄인다.
 * 책 수와 상관없이 늘 같은 크기다. 책이 늘면 책장이 작아지는 게 아니라 옆 쪽이 늘어난다.
 */
function caseSize(area: { width: number; height: number }) {
    const available = Math.max(0, area.height);
    // 높이는 기준 폭(CASE_HEIGHT_BASE)으로 정해서, 책장 폭(CASE_WIDTH)을 바꿔도 높이는 그대로다.
    const natural = area.width * CASE_HEIGHT_BASE * CASE_SOURCE.height / CASE_SOURCE.width;
    const height = Math.min(available, natural * CASE_STRETCH.max);
    // 자리가 아주 낮으면 폭도 같이 줄여서 너무 납작해 보이지 않게 한다.
    const width = Math.min(area.width * CASE_WIDTH, height / CASE_STRETCH.min * CASE_SOURCE.width / CASE_SOURCE.height);
    return { width: Math.floor(width), height: Math.round(height) };
}

/**
 * S-30: 책장. 선반 칸 3개짜리 책장 사진 한 장을 한 쪽으로 보여 주고, 세 칸이 다 차면 옆 쪽으로 넘겨서(스와이프) 이어서 꽂는다.
 * 책장 한 쪽은 화면 남은 자리에 통째로 들어가도록 크기를 정한다(세로 스크롤 없음).
 * 책등은 쪽이 바뀌어도 같은 부모 안에서 위치만 옮겨서, 다시 그리며 사진을 불러오지 않는다(깜빡임 방지).
 */
function ShelfCase({ books, visibleIds, area, resetKey, scroll, onPage, onPages }: ShelfCaseProps) {
    const [, setVersion] = useState(0);

    const remember = (url: string | null, ratio: number | null) => {
        if (!url) return;
        if (ratio === null) {
            if (spineFailures.has(url)) return;
            spineFailures.add(url);
        } else {
            if (spineRatios.get(url) === ratio) return;
            spineRatios.set(url, ratio);
        }
        setVersion(version => version + 1);
    };

    /** 책장 크기가 정해지면 책등 크기, 칸 나누기, 책등 위치를 계산한다. */
    const build = (size: { width: number; height: number }) => {
        const scaleX = size.width / CASE_SOURCE.width;
        const scaleY = size.height / CASE_SOURCE.height;
        const caseLeft = Math.floor((area.width - size.width) / 2);
        const rowWidth = (CASE_SOURCE.right - CASE_SOURCE.left) * scaleX;
        const spineMax = CASE_SOURCE.spine * scaleY;
        const items = books.map(book => {
            const height = Math.round(spineMax * spineHeightScale(book.id));
            const url = book.sideCoverUrl;
            const image = !!url && !spineFailures.has(url);
            const width = image && url
                ? spineImageWidth(spineRatios.get(url), height, spineMax)
                : Math.round(spineMax * SPINE_THICKNESS * spineThicknessScale(book.id));
            return { book, image, width, height };
        });
        // 필터에 맞지 않는 책은 지우지 않고 숨겨 두고(사진을 다시 불러오지 않게), 보이는 책만으로 칸과 배치를 계산한다.
        const toShelfItem = ({ book, width, height }: typeof items[number]) => ({ id: book.id, width, height });
        const rows = packShelfRows(items.filter(item => visibleIds.has(item.book.id)).map(toShelfItem), rowWidth);
        const placed = new Map<string, { placement: ShelfPlacement; position: { left: number; top: number } }>();
        rows.forEach((row, r) => {
            const slot = shelfSlot(r);
            const floor = Math.round(CASE_SOURCE.floors[slot.shelf] * scaleY);
            // 마지막 층이 아니면 남는 폭을 똑바로 선 책 사이에 조금씩 나눠 줄 끝까지 차 보이게 한다.
            // 기댄 책과 받침 사이(맞닿아야 하는 곳)는 건드리지 않는다.
            const joints = row.placements.filter((placement, k) => k > 0 && row.placements[k - 1].angle <= 0 && placement.angle >= 0).length;
            const slack = r < rows.length - 1 ? Math.max(0, rowWidth - shelfRowWidth(row.placements, row.items)) : 0;
            const extra = joints > 0 ? Math.min(MAX_EXTRA_GAP, slack / joints) : 0;
            let x = slot.page * area.width + caseLeft + CASE_SOURCE.left * scaleX;
            row.items.forEach((item, k) => {
                const placement = row.placements[k];
                const joint = k > 0 && row.placements[k - 1].angle <= 0 && placement.angle >= 0;
                x += placement.marginLeft + (joint ? extra : 0);
                placed.set(item.id, { placement, position: { left: x, top: floor - item.height } });
                x += item.width;
            });
        });
        const pages = shelfPageCount(rows.length);
        // 책장 사진은 모든 책을 꽂을 때 필요한 쪽 수만큼 늘 그려 두고, 넘길 수 있는 폭만 지금 필요한 쪽까지로 정한다.
        // 필터를 바꿔 쪽 수가 줄었다 늘어도 사진을 새로 불러오지 않아서 깜빡이지 않는다.
        const builtPages = Math.max(pages, shelfPageCount(packShelfRows(items.map(toShelfItem), rowWidth).length));
        return { size, caseLeft, items, placed, pages, builtPages };
    };
    const { size, caseLeft, items, placed, pages, builtPages } = build(caseSize(area));
    useEffect(() => { onPages(pages); }, [pages, onPages]);
    // 필터를 바꾸면 첫 쪽으로 돌아간다.
    useEffect(() => {
        scroll.current?.scrollTo({ x: 0, animated: false });
        onPage(0);
    }, [resetKey, scroll, onPage]);

    return <View style={styles.case}>
        {/* 검색 중 키보드가 떠 있어도 책등을 한 번에 눌러 상세로 갈 수 있다. */}
        <ScrollView ref={scroll} horizontal pagingEnabled showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
            style={{ width: area.width, height: size.height }}
            onMomentumScrollEnd={event => onPage(Math.round(event.nativeEvent.contentOffset.x / Math.max(1, area.width)))}>
            <View style={{ width: pages * area.width, height: size.height }}>
                {Array.from({ length: builtPages }, (_, p) => <Image key={`case-${p}`} source={bookcase} accessible={false} fadeDuration={0} resizeMode="stretch"
                    style={[styles.caseImage, { left: p * area.width + caseLeft, width: size.width, height: size.height }]} />)}
                {items.map(item => {
                    const spot = placed.get(item.book.id);
                    return <ShelfSpine key={item.book.id} {...item} hidden={!spot}
                        placement={spot?.placement ?? { id: item.book.id, ...HIDDEN_PLACEMENT }} position={spot?.position ?? null}
                        onRatio={ratio => remember(item.book.sideCoverUrl, isSpineImageRatio(ratio) ? ratio : null)}
                        onFail={() => remember(item.book.sideCoverUrl, null)} />;
                })}
            </View>
        </ScrollView>
    </View>;
}

/** S-30: 고른 상태·장르에 맞는 책이 없을 때 보여 줄 안내 문구 */
function emptyMessage(status: ShelfStatus | null, genre: Genre | null) {
    if (status !== null && genre !== null) return '고른 조건에 맞는 책이 없어요. 다른 장르나 상태를 골라 보세요.';
    if (genre !== null) return `${genre} 책이 없어요.`;
    return status !== null ? emptyFilterMessages[status] : '';
}

/** S-30: 책장 제목. 고른 상태·장르를 앞에 붙인다(예: "읽는 중 · 소설/시 · 2권"). 아무것도 안 고르면 "전체 · N권" */
function shelfHeading(status: ShelfStatus | null, genre: Genre | null, count: number) {
    const parts: string[] = [];
    if (status !== null) parts.push(bookStatusLabels[status]);
    if (genre !== null) parts.push(genre);
    return `${parts.length > 0 ? parts.join(' · ') : '전체'} · ${count}권`;
}

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;
/** ScrollView의 ref 타입(scrollTo를 부를 수 있는 인스턴스) */
type ScrollViewRef = ComponentRef<typeof ScrollView>;
type SheetOption = { key: string; label: string; count: number; selected: boolean; icon?: IconName; onPress: () => void };

/** S-30: 아래에서 올라오는 선택 시트. 상태 선택과 장르 선택이 같은 모양을 쓴다. */
function ChoiceSheet({ title, options, onClose }: { title: string; options: SheetOption[]; onClose: () => void }) {
    const insets = useSafeAreaInsets();
    return <View style={styles.sheetRoot}>
        <Pressable style={styles.backdrop} accessibilityRole="button" accessibilityLabel={`${title} 닫기`} onPress={onClose} />
        <View accessibilityViewIsModal style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
            <Text accessibilityRole="header" style={shelfStyles.title}>{title}</Text>
            <ScrollView style={styles.sheetList}>
                {options.map(option => <Pressable key={option.key} accessibilityRole="button" accessibilityState={{ selected: option.selected }}
                    accessibilityLabel={`${option.label} ${option.count}권`} onPress={option.onPress}
                    style={({ pressed }) => [styles.option, pressed && shelfStyles.pressed]}>
                    <View style={styles.optionLeft}>
                        {option.icon && <MaterialCommunityIcons name={option.icon} color={colors.brand.espresso} size={sizes.icon * 0.75} accessible={false} />}
                        <Text style={[shelfStyles.body, option.selected && styles.optionSelected]}>{option.label}</Text>
                    </View>
                    <View style={styles.optionRight}>
                        <Text style={shelfStyles.muted}>{option.count}권</Text>
                        {option.selected
                            ? <MaterialCommunityIcons name="check" color={colors.brand.espresso} size={sizes.icon} accessible={false} />
                            : <View style={styles.checkSpace} />}
                    </View>
                </Pressable>)}
            </ScrollView>
        </View>
    </View>;
}

/** S-30: 제목 줄 오른쪽의 작은 필터 버튼(상태·장르). 고르면 진한 테두리와 굵은 글씨로 표시한다. */
function FilterButton({ label, name, value, active, icon, onPress }: {
    label: string; name: string; value: string; active: boolean; icon: IconName; onPress: () => void;
}) {
    return <Pressable accessibilityRole="button" accessibilityLabel={`${name} 선택, 지금은 ${value}`} onPress={onPress}
        style={({ pressed }) => [shelfStyles.choice, styles.filterButton, active && shelfStyles.selected, pressed && shelfStyles.pressed]}>
        <MaterialCommunityIcons name={icon} color={colors.brand.espresso} size={sizes.icon * 0.75} accessible={false} />
        <Text numberOfLines={1} style={[styles.filterButtonText, active && styles.filterTextSelected]}>{label}</Text>
        <MaterialCommunityIcons name="chevron-down" color={colors.brand.espresso} size={sizes.icon * 0.75} accessible={false} />
    </Pressable>;
}

/**
 * S-30: '책장' 제목 오른쪽의 책 검색창. 늘 펼쳐 둔 알약 모양(라운지 검색창과 같은 sandSoft, 높이 44dp)이다.
 * 글자를 쳐도 책장은 다시 그리지 않고, 결과는 검색창 아래에 목록으로 띄운다.
 */
function SearchField({ query, onChange, onFocusChange }: { query: string; onChange: (text: string) => void; onFocusChange: (focused: boolean) => void }) {
    return <View style={styles.searchField}>
        <MaterialCommunityIcons name="magnify" color={colors.text.muted} size={sizes.icon * 0.75} accessible={false} />
        <TextInput value={query} onChangeText={onChange} accessibilityLabel="책장 검색어"
            placeholder="책 검색" placeholderTextColor={colors.text.muted} returnKeyType="search"
            autoCorrect={false} autoCapitalize="none" onSubmitEditing={() => Keyboard.dismiss()}
            onFocus={() => onFocusChange(true)} onBlur={() => onFocusChange(false)} style={styles.searchInput} />
        {query !== '' && <Pressable accessibilityRole="button" accessibilityLabel="검색어 지우기" onPress={() => onChange('')}
            hitSlop={PAGER_SLOP} style={({ pressed }) => [styles.clearButton, pressed && shelfStyles.pressed]}>
            <MaterialCommunityIcons name="close-circle" color={colors.brand.espresso} size={sizes.icon} accessible={false} />
        </Pressable>}
    </View>;
}

/**
 * S-30: 검색 결과. 책장 위에 겹쳐 띄우는 목록(라운지 자동완성과 같은 모양)이라 글자를 칠 때 책장을 다시 그리지 않는다.
 * 표지·제목·저자·상태를 보여 주고, 누르면 책 상세로 간다. 검색어가 비어 있으면 아무것도 띄우지 않는다.
 */
function SearchResults({ query, books, maxHeight, onOpen }: {
    query: string; books: readonly BookRecord[]; maxHeight: number; onOpen: (book: BookRecord) => void;
}) {
    if (query.trim() === '') return null;
    if (books.length === 0) return <View testID="shelf-search-results" style={[styles.results, styles.resultMessage]}>
        <Text accessibilityLiveRegion="polite" style={shelfStyles.muted}>{`'${query.trim()}'에 맞는 책이 없어요.`}</Text>
    </View>;
    return <View testID="shelf-search-results" accessibilityRole="list" accessibilityLabel={`찾은 책 ${books.length}권`} style={[styles.results, { maxHeight }]}>
        <ScrollView keyboardShouldPersistTaps="handled">
            {books.map((book, index) => <Pressable key={book.id} accessibilityRole="button"
                accessibilityLabel={`${book.title}, ${book.author}, ${bookStatusLabels[book.status]}`} accessibilityHint="책 상세를 열어요"
                onPress={() => onOpen(book)}
                style={({ pressed }) => [styles.result, index > 0 && styles.resultDivider, pressed && styles.resultPressed]}>
                <BookCover key={book.coverUrl ?? 'none'} uri={book.coverUrl} genre={book.genre} width={spacing.xxl} />
                <View style={styles.resultText}>
                    <Text numberOfLines={1} style={styles.resultTitle}>{book.title}</Text>
                    {book.author.trim() !== '' && <Text numberOfLines={1} style={shelfStyles.muted}>{book.author}</Text>}
                    <Text style={shelfStyles.muted}>{bookStatusLabels[book.status]}</Text>
                </View>
            </Pressable>)}
        </ScrollView>
    </View>;
}

/** S-30: 쪽 넘김(‹ 1 / 2 ›). 쪽이 여러 개일 때 제목 줄에 보인다. 스와이프를 못 하는 사용자(스크린리더 등)도 버튼으로 넘길 수 있다. */
function Pager({ current, pages, onGo }: { current: number; pages: number; onGo: (page: number) => void }) {
    const first = current === 0;
    const last = current === pages - 1;
    return <View style={styles.pager}>
        <Pressable accessibilityRole="button" accessibilityLabel="이전 책장" accessibilityState={{ disabled: first }}
            disabled={first} onPress={() => onGo(current - 1)} hitSlop={PAGER_SLOP}
            style={({ pressed }) => [styles.pageButton, first && styles.pageButtonDisabled, pressed && shelfStyles.pressed]}>
            <MaterialCommunityIcons name="chevron-left" color={colors.brand.espresso} size={sizes.icon} accessible={false} />
        </Pressable>
        <Text accessibilityLabel={`책장 ${pages}쪽 중 ${current + 1}쪽`} style={styles.pageText}>{`${current + 1}/${pages}`}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="다음 책장" accessibilityState={{ disabled: last }}
            disabled={last} onPress={() => onGo(current + 1)} hitSlop={PAGER_SLOP}
            style={({ pressed }) => [styles.pageButton, last && styles.pageButtonDisabled, pressed && shelfStyles.pressed]}>
            <MaterialCommunityIcons name="chevron-right" color={colors.brand.espresso} size={sizes.icon} accessible={false} />
        </Pressable>
    </View>;
}

// S-30 책장 · FR-04, FR-17
export default function ShelfScreen() {
    const insets = useSafeAreaInsets();
    const { repository, error, retry } = useShelfRepository();
    const [filter, setFilter] = useState<ShelfStatus | null>(null);
    const [genre, setGenre] = useState<Genre | null>(null);
    const [sheet, setSheet] = useState<'status' | 'genre' | null>(null);
    const [query, setQuery] = useState('');
    const [typing, setTyping] = useState(false);
    const [area, setArea] = useState<{ width: number; height: number } | null>(null);
    const [page, setPage] = useState(0);
    const [pages, setPages] = useState(1);
    const scroll = useRef<ScrollViewRef>(null);
    const current = Math.min(page, pages - 1);
    const goTo = (next: number) => {
        const target = Math.min(Math.max(next, 0), pages - 1);
        scroll.current?.scrollTo({ x: target * (area ?? FALLBACK_AREA).width, animated: true });
        setPage(target);
    };

    const books = repository ? repository.books.list() : [];
    const counts = countShelfStatuses(books);
    const total = counts.READING + counts.DONE + counts.WANT;
    const statusBooks = filterShelfBooks(books, filter);
    const genreCounts = countShelfGenres(statusBooks);
    const groups = groupShelfBooks(filterShelfGenre(statusBooks, genre));
    // S-30: 책장은 하나다. 모든 책을 장르끼리 이어서 꽂아 두고, 상태·장르 필터는 보일 책만 고른다.
    // 필터를 바꿔도 책장과 책등을 다시 그리지 않아서 깜빡이지 않는다.
    const shelfBooks = groupShelfBooks(books).flatMap(group => group.books);
    const visibleIds = new Set(groups.flatMap(group => group.books.map(book => book.id)));
    const visibleCount = visibleIds.size;
    // S-30 검색은 상태·장르 필터와 상관없이 책장 전체에서 찾는다. 책장은 그대로 두고 결과만 목록으로 띄운다.
    const found = query.trim() === '' ? [] : searchShelfBooks(shelfBooks, query);

    const statusOptions: SheetOption[] = [
        { key: 'all', label: '전체', count: total, selected: filter === null, onPress: () => { setFilter(null); setSheet(null); } },
        ...FILTERS.map(status => ({
            key: status, label: bookStatusLabels[status], count: counts[status], selected: filter === status, icon: bookStatusIcons[status],
            onPress: () => { setFilter(status); setSheet(null); },
        })),
    ];
    const genreOptions: SheetOption[] = [
        { genre: null, count: genreCounts.reduce((sum, item) => sum + item.count, 0) },
        ...genreCounts,
    ].map(option => ({
        key: option.genre ?? 'all', label: option.genre ?? '전체', count: option.count, selected: genre === option.genre,
        onPress: () => { setGenre(option.genre); setSheet(null); },
    }));

    let content;
    if (error) content = <StateView kind="error" message="책장을 불러오지 못했어요." onRetry={retry} />;
    else if (!repository) content = <StateView kind="loading" />;
    else if (total === 0) content = <StateView kind="empty" message="아직 책장에 책이 없어요. 홈에서 읽는 책이나 읽고 싶은 책을 등록해 주세요." />;
    else content = <>
        {/* S-30: 상태·장르 필터는 제목 줄 오른쪽의 작은 버튼 두 개로 두고, 고르는 건 아래에서 올라오는 시트에서 한다.
            버튼 줄을 따로 두지 않아 책장을 세로로 크게 보여 준다. 고른 내용은 제목에 보인다. */}
        <View style={styles.titleRow}>
            {visibleCount > 0
                ? <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[shelfStyles.title, styles.titleText]}>
                    {shelfHeading(filter, genre, visibleCount)}
                </Text>
                : <View style={styles.titleText} />}
            {pages > 1 && <Pager current={current} pages={pages} onGo={goTo} />}
            <FilterButton label="상태" name="상태" value={filter !== null ? bookStatusLabels[filter] : '전체'} active={filter !== null}
                icon={filter !== null ? bookStatusIcons[filter] : 'bookshelf'} onPress={() => setSheet('status')} />
            <FilterButton label="장르" name="장르" value={genre ?? '전체'} active={genre !== null}
                icon="shape-outline" onPress={() => setSheet('genre')} />
        </View>

        {/* 탭 화면은 아래 탭 바가 안전 영역을 이미 비워 주므로, Screen이 아래에 한 번 더 비운 안전 영역과 여백을 책장 자리로 쓴다. */}
        <View style={[styles.shelfArea, { marginBottom: -(insets.bottom + spacing.xl - spacing.sm) }]} onLayout={event => {
            const { width, height } = event.nativeEvent.layout;
            if (width <= 0 || height <= 0) return;
            // Android는 키보드가 뜨면 화면이 줄어든다. 검색창에 쓰는 중에는 책장이 작아지지 않게 전에 잰 크기를 그대로 쓴다.
            setArea(prev => typing && prev && prev.width === width && prev.height > height ? prev : { width, height });
        }}>
            {(filter !== null || genre !== null) && groups.length === 0 && <StateView kind="empty" message={emptyMessage(filter, genre)} />}
            <View style={visibleCount === 0 && styles.hiddenSection}
                pointerEvents={visibleCount === 0 ? 'none' : 'auto'} accessibilityElementsHidden={visibleCount === 0}
                importantForAccessibility={visibleCount === 0 ? 'no-hide-descendants' : 'auto'}>
                <ShelfCase books={shelfBooks} visibleIds={visibleIds} area={area ?? FALLBACK_AREA} resetKey={`${filter ?? ''}|${genre ?? ''}`}
                    scroll={scroll} onPage={setPage} onPages={setPages} />
            </View>
        </View>

        {/* 검색 결과는 검색창 바로 아래, 제목 줄과 책장 위에 겹쳐 띄운다. 화면 내용 안이라 Android에서도 누를 수 있다. */}
        <SearchResults query={query} books={found} maxHeight={(area ?? FALLBACK_AREA).height}
            onOpen={book => { Keyboard.dismiss(); setQuery(''); router.push({ pathname: '/book/[id]', params: { id: book.id } }); }} />

        <Modal visible={sheet !== null} transparent animationType="slide" onRequestClose={() => setSheet(null)}>
            {sheet === 'status' && <ChoiceSheet title="상태 선택" options={statusOptions} onClose={() => setSheet(null)} />}
            {sheet === 'genre' && <ChoiceSheet title="장르 선택" options={genreOptions} onClose={() => setSheet(null)} />}
        </Modal>
    </>;

    // S-30: 화면 전체는 스크롤하지 않는다. 책장 한 쪽이 남은 자리에 통째로 들어가고, 더 많은 책은 옆으로 넘겨 본다.
    // 책 검색창은 책이 있을 때만 '책장' 제목 오른쪽 빈자리에 길게 둔다.
    const searchAction = repository && !error && total > 0 ? <SearchField query={query} onChange={setQuery} onFocusChange={setTyping} /> : undefined;
    return <Screen title="책장" scroll={false} action={searchAction}>{content}</Screen>;
}

const styles = StyleSheet.create({
    filterTextSelected: { fontFamily: typography.heading.fontFamily },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    titleText: { flex: 1 },
    filterButton: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: spacing.sm, paddingHorizontal: spacing.sm },
    filterButtonText: { ...typography.label, color: colors.brand.espresso },
    // 책 검색창: 라운지 검색창과 같은 sandSoft 알약. '책장' 제목 옆 남는 폭을 대부분 쓰고, 제목 줄 높이(44dp)에 맞춘다.
    searchField: { flex: 2.4, height: sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingLeft: spacing.md,
        borderRadius: radii.pill, backgroundColor: colors.surface.sandSoft },
    searchInput: { flex: 1, height: sizes.minTouch, paddingVertical: 0, ...typography.body, color: colors.brand.espresso },
    clearButton: { width: sizes.minTouch, height: sizes.minTouch, alignItems: 'center', justifyContent: 'center' },
    // 검색 결과 목록: 검색창 바로 아래에 겹쳐 띄우는 카드(라운지 자동완성과 같은 모양). 화면 좌우 여백 안에 맞춘다.
    results: { position: 'absolute', top: RESULTS_TOP, left: spacing.xl, right: spacing.xl, backgroundColor: colors.surface.card, borderWidth: 1, borderColor: colors.line.border,
        borderRadius: radii.button, overflow: 'hidden', elevation: 4, shadowColor: colors.brand.espresso, shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
    resultMessage: { minHeight: sizes.minTouch, justifyContent: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
    result: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: sizes.minTouch, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
    resultDivider: { borderTopWidth: 1, borderTopColor: colors.line.border },
    resultPressed: { backgroundColor: colors.surface.chip },
    resultText: { flex: 1, minWidth: 0, gap: spacing.xs / 2 },
    resultTitle: { ...typography.titleSmall, color: colors.brand.espresso },
    // 책장 자리는 남은 높이를 모두 쓴다. 여기 크기를 재서 책장 한 쪽 크기를 정한다.
    shelfArea: { flex: 1 },
    case: {},
    caseImage: { position: 'absolute', top: 0 },
    // 쪽 넘김은 제목 줄에서 책 수와 상태 버튼 사이에 둔다.
    pager: { flexDirection: 'row', alignItems: 'center' },
    pageButton: { width: PAGER_BUTTON, height: PAGER_BUTTON, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
    pageButtonDisabled: { opacity: 0.4 },
    pageText: { ...typography.label, color: colors.brand.espresso, fontVariant: ['tabular-nums'] },
    // 숨김은 display: 'none'을 쓰지 않는다. 새 아키텍처(Fabric)는 display: 'none'인 뷰의 네이티브 뷰를 없애서,
    // 다시 보일 때 책장·책등 사진을 처음부터 다시 불러오며 깜빡인다. 투명 + 절대 위치로 자리만 비키고 뷰는 그대로 둔다.
    hiddenSpine: { position: 'absolute', left: 0, bottom: 0, opacity: 0 },
    hiddenSection: { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0 },
    spinePlaced: { position: 'absolute' },
    spineBase: { overflow: 'hidden', borderTopLeftRadius: radii.small, borderTopRightRadius: radii.small },
    spine: { paddingVertical: spacing.sm, alignItems: 'center', borderWidth: 1, borderBottomWidth: 0, borderColor: colors.line.border },
    spineTitle: { ...typography.caption, textAlign: 'center' },
    // 책 사이 은은한 그림자(오른쪽)
    spineShade: { position: 'absolute', top: 0, bottom: 0, right: 0, width: spacing.xs / 2, backgroundColor: colors.brand.espresso, opacity: 0.25 },
    reading: { backgroundColor: colors.brand.espresso },
    done: { backgroundColor: colors.text.muted },
    want: { backgroundColor: colors.brand.sand },
    sheetRoot: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...StyleSheet.absoluteFill },
    sheet: { maxHeight: '70%', gap: spacing.md, paddingTop: spacing.xl, paddingHorizontal: spacing.xl, backgroundColor: colors.surface.paper, borderTopLeftRadius: radii.card, borderTopRightRadius: radii.card, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.line.border },
    option: { minHeight: sizes.minTouch, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.line.border },
    sheetList: { flexGrow: 0 },
    optionLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    optionRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    optionSelected: { fontFamily: typography.heading.fontFamily },
    checkSpace: { width: sizes.icon },
});

const spineBackground = { READING: styles.reading, DONE: styles.done, WANT: styles.want } as const;
