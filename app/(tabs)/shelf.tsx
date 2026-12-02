import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Image, Keyboard, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Screen, StateView } from '../../src/components';
import { isHorizontalSwipe, swipeMonthDelta } from '../../src/domain/calendarSwipe';
import type { Genre } from '../../src/domain/pageRules';
import { countShelfGenres, countShelfStatuses, filterShelfBooks, filterShelfGenre, groupShelfBooks, type ShelfStatus } from '../../src/domain/shelfRules';
import type { BookRecord } from '../../src/db/schema';
import { searchShelfBooks } from '../../src/domain/shelfSearch';
import { spineTouchRanges } from '../../src/domain/shelfTouch';
import { isSpineImageRatio, packShelfRows, shelfPageCount, shelfRowWidth, shelfSlot, spineHeightScale, spineThicknessScale, type ShelfPlacement } from '../../src/domain/spineRules';
import { BookCover } from '../../src/shelf/BookCover';
import { bookStatusIcons, bookStatusLabels } from '../../src/shelf/BookStatus';
import { useShelfRepository } from '../../src/shelf/useShelfRepository';
import { shelfStyles } from '../../src/shelf/styles';
import { colors, fontFamilies, radii, sizes, spacing, typography } from '../../src/theme';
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
// tops: 칸마다 위 선반(또는 책장 윗판) 아래쪽 높이. 책을 누르는 영역을 칸 높이 전체로 잡을 때 쓴다(#169).
const CASE_SOURCE = { width: 1026, height: 1437, left: 44, right: 982, floors: [470, 928, 1386], tops: [45, 522, 980], spine: 370 } as const;
/** 기본 책등 두께와 사진 책등 폭의 범위(가장 큰 책등 높이에 대한 비율) */
const SPINE_THICKNESS = 0.16;
const SPINE_IMAGE_MIN = 0.1;
const SPINE_IMAGE_MAX = 0.35;
/** 화면 폭을 재기 전(테스트 포함)에 쓰는 책장 자리 크기 */
const FALLBACK_AREA = { width: 320, height: 480 };
/** #169 쪽 넘김 버튼: 캘린더 달 이동 버튼과 같은 지름 32 동그라미. 모자란 터치 영역(44dp)은 hitSlop으로 채운다 */
const PAGER_BUTTON = sizes.minTouch - spacing.md;
const PAGER_SLOP = (sizes.minTouch - PAGER_BUTTON) / 2;
const PAGER_ICON = sizes.icon - 6;
/** #169 책장 아래 쪽 넘김 줄 높이. 책장 바로 아래 붙이고 버튼 지름만큼만 차지한다(터치 44는 hitSlop). 쪽이 1개라 숨기면 이 자리도 빼지 않는다 */
const PAGER_ROW = PAGER_BUTTON;
/** #169 키우기 전 쪽 넘김 줄 높이(44 + 간격 8). 키우기 전 배율을 다시 계산할 때만 쓴다 */
const PAGER_ROW_BEFORE = sizes.minTouch + spacing.sm;
/** #169 위쪽 줄과 책장 사이 간격을 spacing.lg에서 spacing.xs로 줄이며 책장 자리가 위로 늘어나는 만큼 */
const TOP_GAP_TRIM = spacing.lg - spacing.xs;
/** #169 책장·책을 키우기 전 배율보다 이만큼 키운다(같은 배율이라 한 칸 권수·쪽 나누기는 그대로). 자리가 모자라면 들어가는 만큼만 */
const CASE_GROW = 1.07;
/** #169 양 끝 책의 누르는 영역을 벽 쪽으로 넓힐 수 있는 최대 폭 */
const TOUCH_EDGE_MAX = sizes.minTouch / 2;
/** #169 상태·장르 버튼 높이(약 36). 모자란 터치 영역(44dp)은 위아래 hitSlop으로 채운다 */
const FILTER_HEIGHT = sizes.minTouch - spacing.sm;
const FILTER_SLOP = { top: (sizes.minTouch - FILTER_HEIGHT) / 2, bottom: (sizes.minTouch - FILTER_HEIGHT) / 2 };
const FILTER_ICON = sizes.icon - spacing.sm;
/** 검색 결과 목록을 띄우는 높이: 화면 위 여백 + 제목 줄(44dp) 바로 아래 */
const RESULTS_TOP = spacing.md + sizes.minTouch + spacing.xs;
/** #169 책장 사진 둘레에 그림자가 잘리지 않도록 비워 두는 여백. 그림자가 아래로 지므로 위는 절반만 둔다 */
const CASE_INSET = spacing.xs;
const CASE_INSET_TOP = spacing.xs / 2;
/** 이번 작업 전(main) 책장 비율 규칙: 기준 폭(화면 폭의 0.9)으로 낸 사진 높이를 위아래로 최대 1.45배까지 늘린다 */
const CASE_HEIGHT_BASE = 0.9;
const CASE_STRETCH_MAX = 1.45;
/** #169 화면이 낮아도 책장 폭을 자리 폭의 이 비율 밑으로 줄이지 않는다. 그보다 낮은 화면은 세로로 스크롤한다 */
const CASE_MIN_WIDTH = 0.7;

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
    /** #169 누르는 영역(책장 묶음 안 위치·크기, dp): 세로는 칸 높이 전체, 가로는 옆 책과의 틈 절반씩. 숨긴 책은 null */
    touch: { left: number; top: number; width: number; height: number } | null;
    /** 누르는 영역 안에서 책등 왼쪽 위 위치(dp). 숨긴 책은 null */
    position: { left: number; top: number } | null;
    hidden: boolean;
    onRatio: (ratio: number) => void;
    onFail: () => void;
};

/** S-30: 책등 이미지가 있으면 실제 책등을, 없거나 불러오지 못하면 색 책등과 세로 제목을 보여 준다. */
function ShelfSpine({ book, image, width, height, placement, touch, position, hidden, onRatio, onFail }: SpineProps) {
    const label = `${book.title}, ${book.author}, ${bookStatusLabels[book.status]}, 책 상세 보기`;
    const open = () => router.push({ pathname: '/book/[id]', params: { id: book.id } });
    // S-30: 기운 책은 바닥에 닿은 아래 모서리를 축으로 돌려서 공중에 뜨지 않게 한다.
    const lean = placement.angle === 0 ? null : {
        transform: [{ rotate: `${placement.angle}deg` }],
        transformOrigin: placement.origin === 'right' ? 'right bottom' : 'left bottom',
    };
    const frame = { width, height, ...(position ?? {}) };
    // #169 누르는 영역(투명한 칸)과 보이는 책등을 나눈다. 칸은 기울이지 않고, 안의 책등만 기울인다.
    return <Pressable testID={`spine-touch-${book.id}`} accessibilityRole="button" accessibilityLabel={label} onPress={open}
        accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
        disabled={hidden} pointerEvents={hidden ? 'none' : 'auto'}
        style={[styles.spinePlaced, touch ?? { width, height }, hidden && styles.hiddenSpine]}>
        {({ pressed }) => <View testID={`spine-${book.id}`} pointerEvents="none"
            style={[styles.spineBase, styles.spinePlaced, frame, lean, !image && [styles.spine, spineBackground[book.status]], pressed && shelfStyles.pressed]}>
            {image
                ? <Image testID={`spine-image-${book.id}`} source={{ uri: book.sideCoverUrl ?? undefined }} accessible={false} resizeMode="stretch" fadeDuration={0}
                    onLoad={event => { const { width: w, height: h } = event.nativeEvent.source; if (w > 0 && h > 0) onRatio(w / h); }}
                    onError={onFail} style={{ width, height }} />
                : <Text style={[styles.spineTitle, { color: spineInk[book.status] }]}>{spineTitle(book.title, height)}</Text>}
            <View pointerEvents="none" style={styles.spineShade} />
        </View>}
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
    /** 가로로 넘기는 책장. 쪽 넘김 버튼과 밀기가 이걸로 넘긴다 */
    scroll: RefObject<ScrollViewRef | null>;
    /** 책장을 미는 중: 손가락 가로 이동 거리(dp)만큼 책장을 따라 움직인다 */
    onDrag: (dx: number) => void;
    /** 손을 뗐을 때: 이동 거리·속도로 넘길 쪽을 정한다 */
    onSwipe: (dx: number, vx: number) => void;
    /** 필터가 바뀌어 첫 쪽으로 돌아갔을 때 */
    onPage: (page: number) => void;
    /** 지금 넘길 수 있는 쪽 수가 바뀌었을 때 */
    onPages: (pages: number) => void;
};

/**
 * S-30 · #169: 이번 작업 전(main)과 같은 규칙의 책장 기준 크기(폭 = 자리 폭, 높이 = 남은 높이, 최대 기준 높이의 1.45배).
 * 책등 크기·간격·칸 나누기는 모두 이 기준 크기로 계산해서 한 칸 권수와 쪽 나누기가 main과 같다.
 */
function baseCaseSize(area: { width: number; height: number }) {
    const width = Math.max(1, area.width);
    const natural = width * CASE_HEIGHT_BASE * CASE_SOURCE.height / CASE_SOURCE.width;
    // main의 책장 자리는 위쪽 줄 아래 간격(spacing.lg)을 뺀 높이였다. 간격을 줄여 늘어난 높이는 기준 크기에 넣지 않는다.
    return { width, height: Math.max(1, Math.min(area.height - TOP_GAP_TRIM, natural * CASE_STRETCH_MAX)) };
}

/**
 * S-30 · #169: 기준 크기로 계산한 책장 화면(사진·책등·간격 전부)을 통째로 줄이는 배율.
 * 키우기 전 배율(위쪽 간격 16·쪽 넘김 줄 52를 뺀 높이에 맞춘 배율, 최대 1)의 CASE_GROW배를 목표로 하되,
 * 지금 남은 높이(쪽 넘김 줄이 있을 때 그만큼 뺌)와 자리 폭에 들어가는 만큼만 키운다.
 * 화면이 아주 낮아도 폭이 CASE_MIN_WIDTH 밑으로는 줄지 않는다(그때는 세로로 스크롤).
 */
function caseScale(area: { width: number; height: number }, base: { width: number; height: number }, withPager: boolean) {
    const fitWidth = Math.max(0, area.width - CASE_INSET * 2);
    const before = Math.min(1, fitWidth / base.width,
        Math.max(0, area.height - TOP_GAP_TRIM - (withPager ? PAGER_ROW_BEFORE : 0) - CASE_INSET * 2) / base.height);
    const fitHeight = Math.max(0, area.height - (withPager ? PAGER_ROW : 0) - CASE_INSET_TOP - CASE_INSET);
    return Math.max(CASE_MIN_WIDTH * fitWidth / base.width, Math.min(before * CASE_GROW, fitWidth / base.width, fitHeight / base.height));
}

/**
 * S-30: 책장. 선반 칸 3개짜리 책장 사진 한 장을 한 쪽으로 보여 주고, 세 칸이 다 차면 옆 쪽으로 넘겨서(스와이프) 이어서 꽂는다.
 * 책장 한 쪽은 main 크기로 배치를 계산한 뒤 화면 남은 자리에 들어가도록 통째로 같은 배율로 줄인다(#169).
 * 책등은 쪽이 바뀌어도 같은 부모 안에서 위치만 옮겨서, 다시 그리며 사진을 불러오지 않는다(깜빡임 방지).
 */
function ShelfCase({ books, visibleIds, area, resetKey, scroll, onDrag, onSwipe, onPage, onPages }: ShelfCaseProps) {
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

    /** 기준 책장 크기(main과 같은 크기)로 책등 크기, 칸 나누기, 책장 왼쪽 위 기준 책등 위치를 계산한다. */
    const build = (base: { width: number; height: number }) => {
        const scaleX = base.width / CASE_SOURCE.width;
        const scaleY = base.height / CASE_SOURCE.height;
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
        const placedRows: { page: number; top: number; floor: number; spines: { id: string; placement: ShelfPlacement; left: number; width: number; height: number }[] }[] = [];
        rows.forEach((row, r) => {
            const slot = shelfSlot(r);
            const floor = Math.round(CASE_SOURCE.floors[slot.shelf] * scaleY);
            const spines: typeof placedRows[number]['spines'] = [];
            placedRows.push({ page: slot.page, top: CASE_SOURCE.tops[slot.shelf] * scaleY, floor, spines });
            // 마지막 층이 아니면 남는 폭을 똑바로 선 책 사이에 조금씩 나눠 줄 끝까지 차 보이게 한다.
            // 기댄 책과 받침 사이(맞닿아야 하는 곳)는 건드리지 않는다.
            const joints = row.placements.filter((placement, k) => k > 0 && row.placements[k - 1].angle <= 0 && placement.angle >= 0).length;
            const slack = r < rows.length - 1 ? Math.max(0, rowWidth - shelfRowWidth(row.placements, row.items)) : 0;
            const extra = joints > 0 ? Math.min(MAX_EXTRA_GAP, slack / joints) : 0;
            let x = CASE_SOURCE.left * scaleX;
            row.items.forEach((item, k) => {
                const placement = row.placements[k];
                const joint = k > 0 && row.placements[k - 1].angle <= 0 && placement.angle >= 0;
                x += placement.marginLeft + (joint ? extra : 0);
                spines.push({ id: item.id, placement, left: x, width: item.width, height: item.height });
                x += item.width;
            });
        });
        const pages = shelfPageCount(rows.length);
        // 책장 사진은 모든 책을 꽂을 때 필요한 쪽 수만큼 늘 그려 두고, 넘길 수 있는 폭만 지금 필요한 쪽까지로 정한다.
        // 필터를 바꿔 쪽 수가 줄었다 늘어도 사진을 새로 불러오지 않아서 깜빡이지 않는다.
        const builtPages = Math.max(pages, shelfPageCount(packShelfRows(items.map(toShelfItem), rowWidth).length));
        return { items, placedRows, pages, builtPages, wall: { left: CASE_SOURCE.left * scaleX, right: CASE_SOURCE.right * scaleX } };
    };
    const base = baseCaseSize(area);
    const { items, placedRows, pages, builtPages, wall } = build(base);
    // #169 main 크기로 계산한 책장 화면을 같은 배율로 통째로 줄인다. 쪽이 여러 개면 아래 쪽 넘김 줄 자리를 빼고, 한 쪽뿐이면(버튼 숨김) 빼지 않는다.
    // 쪽 수는 기준 크기로만 정하므로 배율이 바뀌어도 쪽 수는 그대로다.
    const scale = caseScale(area, base, pages > 1);
    const size = { width: base.width * scale, height: base.height * scale };
    const caseLeft = (area.width - size.width) / 2;
    // #169 책등 위치·크기와 누르는 영역을 화면 크기(dp)로 바꾼다. 누르는 영역은 세로로 칸 높이 전체,
    // 가로로 옆 책과의 틈(겹치면 겹친 곳)의 가운데까지다. 양 끝 책은 벽 쪽 틈의 절반(최대 TOUCH_EDGE_MAX)까지 넓힌다.
    const placed = new Map<string, { placement: ShelfPlacement; touch: { left: number; top: number; width: number; height: number }; position: { left: number; top: number } }>();
    for (const row of placedRows) {
        const pageLeft = row.page * area.width + caseLeft;
        const footprints = row.spines.map(spine => ({ left: pageLeft + spine.left * scale, width: spine.width * scale, height: spine.height * scale,
            angle: spine.placement.angle, origin: spine.placement.origin }));
        const ranges = spineTouchRanges(footprints, { left: pageLeft + wall.left * scale, right: pageLeft + wall.right * scale }, TOUCH_EDGE_MAX);
        const top = CASE_INSET_TOP + row.top * scale;
        const height = (row.floor - row.top) * scale;
        row.spines.forEach((spine, k) => {
            const touch = { left: ranges[k].left, top, width: ranges[k].right - ranges[k].left, height };
            placed.set(spine.id, { placement: spine.placement, touch, position: {
                left: footprints[k].left - touch.left,
                top: CASE_INSET_TOP + (row.floor - spine.height) * scale - top,
            } });
        });
    }
    useEffect(() => { onPages(pages); }, [pages, onPages]);
    // #169 책장 영역 밀기: 캘린더 달 넘기기와 같은 규칙이다. 가로 이동이 세로보다 확실히 클 때만 제스처를 가져가서
    // 책등 누르기와 세로 스크롤은 그대로 둔다. 쪽 수나 넘김 함수가 바뀔 때만 다시 만든다(손을 뗀 뒤에만 쪽이 바뀐다).
    const pan = useMemo(() => PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, gesture) => pages > 1 && isHorizontalSwipe(gesture.dx, gesture.dy),
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, gesture) => onDrag(gesture.dx),
        onPanResponderRelease: (_, gesture) => onSwipe(gesture.dx, gesture.vx),
        onPanResponderTerminate: () => onSwipe(0, 0),
    }), [pages, onDrag, onSwipe]);
    // 필터를 바꾸면 첫 쪽으로 돌아간다.
    useEffect(() => {
        scroll.current?.scrollTo({ x: 0, animated: false });
        onPage(0);
    }, [resetKey, scroll, onPage]);

    const caseHeight = size.height + CASE_INSET_TOP + CASE_INSET;
    return <View testID="shelf-case" {...pan.panHandlers}>
        {/* 검색 중 키보드가 떠 있어도 책등을 한 번에 눌러 상세로 갈 수 있다.
            #169 쪽은 손으로 미는 제스처(위)와 아래 쪽 넘김 버튼으로만 넘긴다. 기본 가로 스크롤은 꺼서 두 방식이 다투지 않게 한다. */}
        <ScrollView ref={scroll} horizontal scrollEnabled={false} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
            style={{ width: area.width, height: caseHeight }}>
            <View style={{ width: pages * area.width, height: caseHeight }}>
                {/* #169 책장 사진은 바깥 모서리를 살짝 둥글게 하고 옅은 그림자를 둔다. 사진은 틀 크기 그대로 늘려 그려서 잘리는 곳이 없다. */}
                {Array.from({ length: builtPages }, (_, p) => <View key={`case-${p}`} testID={`shelf-case-frame-${p}`} style={[styles.caseFrame, { left: p * area.width + caseLeft, width: size.width, height: size.height }]}>
                    <Image source={bookcase} accessible={false} fadeDuration={0} resizeMode="stretch"
                        style={[styles.caseImage, { width: size.width, height: size.height }]} />
                </View>)}
                {items.map(item => {
                    const spot = placed.get(item.book.id);
                    // #169 책등 폭·높이·위치(간격 포함)도 책장과 같은 배율로 바꾼다. 기울기 각도는 그대로라 모양이 같다.
                    return <ShelfSpine key={item.book.id} {...item} width={item.width * scale} height={item.height * scale} hidden={!spot}
                        placement={spot?.placement ?? { id: item.book.id, ...HIDDEN_PLACEMENT }} touch={spot?.touch ?? null} position={spot?.position ?? null}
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

/**
 * S-30: 제목 줄 오른쪽의 작은 필터 버튼(상태·장르). 고르면 진한 테두리와 굵은 글씨로 표시한다.
 * #169 높이 약 36 알약(chip 배경). 보이는 높이는 작게, 터치 영역(44dp)은 hitSlop으로 채운다. 큰 글자에서는 높이가 늘어난다.
 */
function FilterButton({ label, name, value, active, icon, onPress }: {
    label: string; name: string; value: string; active: boolean; icon: IconName; onPress: () => void;
}) {
    return <Pressable accessibilityRole="button" accessibilityLabel={`${name} 선택, 지금은 ${value}`} onPress={onPress} hitSlop={FILTER_SLOP}
        style={({ pressed }) => [styles.filterButton, active && shelfStyles.selected, pressed && shelfStyles.pressed]}>
        <MaterialCommunityIcons name={icon} color={colors.brand.espresso} size={FILTER_ICON} accessible={false} />
        <Text style={[styles.filterButtonText, active && styles.filterTextSelected]}>{label}</Text>
        <MaterialCommunityIcons name="chevron-down" color={colors.brand.espresso} size={FILTER_ICON} accessible={false} />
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

/** #169 쪽 넘김 버튼 하나: 캘린더 달 이동 버튼과 같은 32 동그라미(chip 배경, muted chevron). 넘길 쪽이 없으면 흐리게 비활성. */
function PageButton({ direction, disabled, onPress }: { direction: -1 | 1; disabled: boolean; onPress: () => void }) {
    return <Pressable accessibilityRole="button" accessibilityLabel={direction < 0 ? '이전 책장' : '다음 책장'} accessibilityState={{ disabled }}
        disabled={disabled} onPress={onPress} hitSlop={PAGER_SLOP}
        style={({ pressed }) => [styles.pageButton, disabled && styles.pageButtonDisabled, pressed && shelfStyles.pressed]}>
        <Ionicons name={direction < 0 ? 'chevron-back' : 'chevron-forward'} color={colors.text.muted} size={PAGER_ICON} accessible={false} />
    </Pressable>;
}

/**
 * S-30 · #169: 책장 아래 가운데의 쪽 넘김(‹ 1 / 2 ›). 쪽이 여러 개일 때만 보인다.
 * 밀기를 못 하는 사용자(스크린리더 등)도 버튼으로 넘길 수 있다.
 */
function Pager({ current, pages, onGo }: { current: number; pages: number; onGo: (page: number) => void }) {
    return <View style={styles.pager}>
        <PageButton direction={-1} disabled={current === 0} onPress={() => onGo(current - 1)} />
        <Text accessibilityLabel={`책장 ${pages}쪽 중 ${current + 1}쪽`} accessibilityLiveRegion="polite" style={styles.pageText}>{`${current + 1} / ${pages}`}</Text>
        <PageButton direction={1} disabled={current === pages - 1} onPress={() => onGo(current + 1)} />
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
    const pageWidth = (area ?? FALLBACK_AREA).width;
    const goTo = useCallback((next: number) => {
        const target = Math.min(Math.max(next, 0), pages - 1);
        scroll.current?.scrollTo({ x: target * pageWidth, animated: true });
        setPage(target);
    }, [pages, pageWidth]);
    // #169 미는 동안 책장이 손가락을 따라 움직이고(첫·마지막 쪽 밖으로는 안 나감), 손을 떼면 캘린더와 같은 기준으로
    // 왼쪽으로 밀었으면 다음 쪽, 오른쪽이면 이전 쪽으로 넘긴다. 모자라게 밀었으면 제자리로 돌아간다.
    const dragShelf = useCallback((dx: number) => {
        const x = Math.min(Math.max(current * pageWidth - dx, 0), (pages - 1) * pageWidth);
        scroll.current?.scrollTo({ x, animated: false });
    }, [current, pages, pageWidth]);
    const swipeShelf = useCallback((dx: number, vx: number) => goTo(current + swipeMonthDelta(dx, vx, pageWidth)), [goTo, current, pageWidth]);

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
                ? <Text accessibilityRole="header" style={styles.titleText}>{shelfHeading(filter, genre, visibleCount)}</Text>
                : <View style={styles.titleSpace} />}
            <FilterButton label="상태" name="상태" value={filter !== null ? bookStatusLabels[filter] : '전체'} active={filter !== null}
                icon={filter !== null ? bookStatusIcons[filter] : 'bookshelf'} onPress={() => setSheet('status')} />
            <FilterButton label="장르" name="장르" value={genre ?? '전체'} active={genre !== null}
                icon="shape-outline" onPress={() => setSheet('genre')} />
        </View>

        {/* 탭 화면은 아래 탭 바가 안전 영역을 이미 비워 주므로, Screen이 아래에 한 번 더 비운 안전 영역과 여백을 책장 자리로 쓴다.
            #169 책장과 아래 쪽 넘김 줄이 이 자리에 함께 들어가도록 책장 크기를 정하고, 그래도 넘치는 작은 화면에서는 세로로 스크롤한다. */}
        <ScrollView testID="shelf-area" style={[styles.shelfArea, { marginTop: -TOP_GAP_TRIM, marginBottom: -(insets.bottom + spacing.xl - spacing.sm) }]} keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false} onLayout={event => {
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
                    scroll={scroll} onDrag={dragShelf} onSwipe={swipeShelf} onPage={setPage} onPages={setPages} />
                {pages > 1 && <Pager current={current} pages={pages} onGo={goTo} />}
            </View>
        </ScrollView>

        {/* 검색 결과는 검색창 바로 아래, 제목 줄과 책장 위에 겹쳐 띄운다. 화면 내용 안이라 Android에서도 누를 수 있다. */}
        <SearchResults query={query} books={found} maxHeight={(area ?? FALLBACK_AREA).height}
            onOpen={book => { Keyboard.dismiss(); setQuery(''); router.push({ pathname: '/book/[id]', params: { id: book.id } }); }} />

        <Modal visible={sheet !== null} transparent animationType="slide" onRequestClose={() => setSheet(null)}>
            {sheet === 'status' && <ChoiceSheet title="상태 선택" options={statusOptions} onClose={() => setSheet(null)} />}
            {sheet === 'genre' && <ChoiceSheet title="장르 선택" options={genreOptions} onClose={() => setSheet(null)} />}
        </Modal>
    </>;

    // S-30: 제목 줄은 고정하고 책장 자리만 필요할 때(작은 화면) 세로로 스크롤한다. 더 많은 책은 옆으로 넘겨 본다.
    // 책 검색창은 책이 있을 때만 '책장' 제목 오른쪽 빈자리에 길게 둔다.
    const searchAction = repository && !error && total > 0 ? <SearchField query={query} onChange={setQuery} onFocusChange={setTyping} /> : undefined;
    return <Screen title="책장" scroll={false} action={searchAction}>{content}</Screen>;
}

const styles = StyleSheet.create({
    filterTextSelected: { fontFamily: fontFamilies.bold },
    // #169 위쪽 줄: 다른 화면 섹션 제목 줄처럼 최소 44 높이에 가운데 맞춤. 책 수는 본문 크기 medium·muted로 한 단계 낮춘다.
    titleRow: { minHeight: sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    titleText: { flex: 1, ...typography.body, fontFamily: fontFamilies.medium, color: colors.text.muted },
    titleSpace: { flex: 1 },
    filterButton: { minHeight: FILTER_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: spacing.xs / 2, paddingHorizontal: spacing.md,
        paddingVertical: spacing.xs / 2, borderRadius: radii.pill, backgroundColor: colors.surface.chip },
    filterButtonText: { ...typography.bodySmall, fontFamily: fontFamilies.medium, color: colors.brand.espresso },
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
    // #169 책장 사진 틀: 바깥 모서리만 작게 둥글게, 옅은 그림자. 그림자를 그리도록 바탕색을 둔다(사진에 가려 보이지 않는다).
    caseFrame: { position: 'absolute', top: CASE_INSET_TOP, borderRadius: radii.small, backgroundColor: colors.brand.sand,
        elevation: 3, shadowColor: colors.brand.espresso, shadowOpacity: 0.15, shadowRadius: spacing.xs, shadowOffset: { width: 0, height: 2 } },
    caseImage: { borderRadius: radii.small },
    // #169 쪽 넘김은 책장 아래 가운데에 둔다(캘린더 달 이동 줄과 같은 모양).
    pager: { minHeight: PAGER_ROW, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md },
    pageButton: { width: PAGER_BUTTON, height: PAGER_BUTTON, borderRadius: PAGER_BUTTON / 2, alignItems: 'center', justifyContent: 'center',
        backgroundColor: colors.surface.chip },
    pageButtonDisabled: { opacity: 0.4 },
    pageText: { ...typography.label, color: colors.text.muted, fontVariant: ['tabular-nums'], textAlign: 'center', flexShrink: 1 },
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
