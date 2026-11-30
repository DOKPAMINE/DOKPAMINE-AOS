import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRef, useState, type Ref } from 'react';
import { router } from 'expo-router';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import type { BookReviewGroup } from '../api/types';
import { Screen, StateView } from '../components';
import { boxLikeTotal, findBookGroup, groupCover, groupReviewBoxes, sortReviewBoxes, type ReviewBoxOrder } from '../domain/loungeRules';
import { LikedCover } from '../my/LikedCover';
import { colors } from '../theme';
import { BookSearchField, SearchDismissArea, pickBookHint, type BookSearchFieldHandle, type SelectedBook } from './BookSearchField';
import { FeedCard } from './FeedCard';
import { useBookReviews, useRelativeTimeBase } from './queries';
import { QueryError } from './QueryState';
import { ReviewRow } from './ReviewRow';
import { infoChipIconSize, segmentHitSlop, styles } from './styles';

const orders: { value: ReviewBoxOrder; label: string }[] = [
    { value: 'latest', label: '최신순' },
    { value: 'likes', label: '좋아요 많은 순' },
];

/**
 * S-71 · FR-16 책별 감상. #124 라운지나 이 화면 위쪽 검색창의 자동완성에서 고른 책 묶음 하나를 보여 준다.
 * query는 그 목록을 만든 검색어, bookKey는 고른 책 묶음이다. 그 검색어의 서버 결과에서 bookKey 묶음을 찾고,
 * 그 사이 감상이 지워지는 등으로 묶음이 없어졌으면 빈 안내를, 고른 책 없이 들어왔으면 책을 골라 달라는 안내를 보여 준다.
 * 위에 #156 책 정보 카드(BookInfoCard. 표지: coverUrl이 있는 첫 감상의 표지, 없으면 책 아이콘 칸 / 제목·저자·"감상 N명"·좋아요 합계 칩)를 두고,
 * 그 아래 "감상" 제목과 오른쪽 작은 정렬 세그먼트(좁으면 아래 줄), 그 아래 라운지 카드 모양의 사람 카드를 둔다. N은 사람의 책 박스 수다.
 * 사람 카드에는 표지와 책 제목 없이 닉네임·쓴 때, 대표 감상 1줄, 좋아요 합계만 둔다. 박스는 S-76, userBookId가 없는 예전 응답의 감상은 S-72로 간다.
 * [최신순]·[좋아요 많은 순]은 박스 순서에만 적용한다. 기본은 최신순이고, 다른 책을 고르면 최신순으로 되돌린다.
 * 맨 위에 라운지와 같은 검색창을 두고 고른 책의 제목으로 채운다. 여기서 다른 책을 고르면 새 화면을 쌓지 않고
 * 이 화면의 파라미터만 바꿔 결과를 다시 받는다. 그래서 뒤로 가기는 언제나 라운지로 간다.
 * 같은 책을 다시 고르면 파라미터가 그대로이므로 결과를 직접 다시 받는다(refetch).
 */
export function BookReviewsScreen({ query, bookKey, title }: { query: string; bookKey: string; title: string }) {
    // 고른 책(bookKey) 없이 열리면 보여 줄 책이 없으므로 요청하지 않는다.
    const result = useBookReviews(bookKey ? query : '');
    const now = useRelativeTimeBase(result.dataUpdatedAt);
    // 정렬은 고른 책에 묶어 둔다. 다른 책을 고르면 저장된 정렬이 다른 책의 것이므로 최신순으로 본다.
    const selection = `${query}
${bookKey}`;
    const [sort, setSort] = useState<{ selection: string; order: ReviewBoxOrder }>({ selection, order: 'latest' });
    const order = sort.selection === selection ? sort.order : 'latest';
    const setOrder = (next: ReviewBoxOrder) => setSort({ selection, order: next });
    const selectBook = (book: SelectedBook) => {
        if (book.query === query && book.bookKey === bookKey) void result.refetch();
        else router.setParams({ query: book.query, bookKey: book.bookKey, title: book.bookTitle });
    };
    const group = result.data ? findBookGroup(result.data, bookKey) : undefined;
    const search = useRef<BookSearchFieldHandle>(null);
    return (
        <Screen title="책별 감상" keyboardShouldPersistTaps="handled"
            back={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/lounge')}>
            <View style={styles.section}>
                {/* 다른 책을 고르면 key로 검색창을 새로 만들어 그 책의 제목으로 채운다. */}
                <SearchAgain key={selection} ref={search} title={title} onSelectBook={selectBook} />
            </View>
            {/* #124 검색창 밖(정렬 버튼·감상 박스 등)을 누르면 키보드와 자동완성을 닫는다. */}
            <SearchDismissArea search={search}>
                {!query.trim() || !bookKey ? <StateView kind="empty" message={pickBookHint} />
                    : result.isError ? <QueryError error={result.error} retry={() => { void result.refetch(); }} />
                        : result.isPending ? <StateView kind="loading" />
                            : !group ? <StateView kind="empty" message="아직 공개된 감상이 없어요" />
                                : <BookGroup group={group} order={order} onOrderChange={setOrder} now={now} />}
            </SearchDismissArea>
        </Screen>
    );
}

function BookGroup({ group, order, onOrderChange, now }: {
    group: BookReviewGroup; order: ReviewBoxOrder; onOrderChange: (order: ReviewBoxOrder) => void;
    /** #148 상대 시간의 기준 시각(목록을 받은 시각). */
    now: number;
}) {
    const cover = groupCover(group.reviews);
    // 사람의 책 하나가 박스 하나이므로 박스 수가 감상을 남긴 사람 수다.
    const boxes = sortReviewBoxes(groupReviewBoxes(group.reviews), order);
    // #156 사람 줄 합계(boxLikeTotal)를 모두 더한 값은 묶음 감상 전체의 좋아요 합계와 같다.
    const likes = boxLikeTotal(group);
    return (
        <View testID="book-group" style={styles.section}>
            <BookInfoCard title={group.bookTitle} author={group.bookAuthor} coverUrl={cover.uri} readers={boxes.length} likes={likes} />
            <View testID="book-group-count-row" style={styles.countRow}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>감상</Text>
                <View accessibilityRole="radiogroup" accessibilityLabel="감상 정렬" style={styles.segment}>
                    {orders.map(option => {
                        const selected = option.value === order;
                        return (
                            <Pressable key={option.value} testID={`sort-${option.value}`} accessibilityRole="radio" accessibilityLabel={option.label}
                                accessibilityState={{ selected, checked: selected }} onPress={() => onOrderChange(option.value)}
                                hitSlop={segmentHitSlop} style={[styles.segmentItem, selected && styles.segmentSelected]}>
                                <Text style={[styles.segmentText, selected && styles.segmentSelectedText]}>{option.label}</Text>
                            </Pressable>
                        );
                    })}
                </View>
            </View>
            {boxes.map(box => box.userBookId
                ? <FeedCard key={box.key} item={box.representative} now={now} showBook={false} likes={boxLikeTotal(box)} />
                : <ReviewRow key={box.key} item={box.representative} />)}
        </View>
    );
}

/** #156 S-71 책 정보 표지 크기. */
export const BOOK_INFO_COVER = { width: 76, height: 110 } as const;

/**
 * #156 S-71 책 정보 카드: sandSoft 카드 안 왼쪽에 큰 표지(옅은 그림자), 오른쪽에 제목(medium, 2줄까지) / 저자(작게 muted) /
 * 흰 칩 "감상 N명"과 "♥ 합계"(하트 error, 숫자 muted)를 둔다. 칩은 넘치면 다음 줄로 내려간다. ISBN은 보여 주지 않는다.
 * 스크린리더는 제목을 머리글로, 칩을 "감상 N명", "좋아요 합계 N개"로 읽는다.
 */
function BookInfoCard({ title, author, coverUrl, readers, likes }: {
    title: string; author: string; coverUrl: string | null; readers: number; likes: number;
}) {
    return (
        <View testID="book-group-header" style={styles.bookInfo}>
            <View testID="book-group-cover" style={styles.bookInfoCover}>
                <LikedCover key={coverUrl ?? 'none'} uri={coverUrl} width={BOOK_INFO_COVER.width} height={BOOK_INFO_COVER.height} />
            </View>
            <View testID="book-group-header-text" style={styles.bookInfoText}>
                <Text accessibilityRole="header" style={styles.bookInfoTitle} numberOfLines={2} ellipsizeMode="tail">{title}</Text>
                {author.trim() ? <Text style={styles.muted}>{author}</Text> : null}
                <View style={styles.bookInfoChips}>
                    <InfoChip testID="book-group-readers" label={`감상 ${readers}명`} text={`감상 ${readers}명`} />
                    <InfoChip testID="book-group-likes" label={`좋아요 합계 ${likes}개`} text={String(likes)} icon="heart" iconColor={colors.state.error} />
                </View>
            </View>
        </View>
    );
}

/**
 * #156 S-71 책 정보 카드의 흰 칩. 두 칩이 같은 높이(28dp 이상)·글자(작게 muted)·좌우 여백이고, 아이콘(약 14dp)과 글자는 세로 가운데다.
 * 높이는 최소값만 둬서 큰 글씨에서는 두 칩이 함께 늘어나 잘리지 않는다. 스크린리더는 칩 하나를 label로 한 번에 읽는다.
 * (공통 Chip은 chip 바탕·caption 글자로 모양이 달라, 아이콘 옵션을 넣지 않고 이 화면 전용으로 둔다.)
 */
function InfoChip({ text, label, icon, iconColor, testID }: {
    text: string; label: string; icon?: 'heart'; iconColor?: string; testID: string;
}) {
    const { fontScale } = useWindowDimensions();
    return (
        <View testID={testID} accessible accessibilityLabel={label} style={styles.infoChip}>
            {icon ? <MaterialCommunityIcons testID={`${testID}-icon`} name={icon} size={Math.round(infoChipIconSize * fontScale)} color={iconColor} accessible={false} /> : null}
            <Text style={styles.infoChipText}>{text}</Text>
        </View>
    );
}

/** S-71 맨 위 검색창. 들어올 때(또는 다른 책을 고를 때) 고른 책의 제목으로 채운다. */
function SearchAgain({ title, onSelectBook, ref }: { title: string; onSelectBook: (book: SelectedBook) => void; ref?: Ref<BookSearchFieldHandle> }) {
    const [input, setInput] = useState(title);
    return <BookSearchField ref={ref} value={input} onChangeText={setInput} onSelectBook={onSelectBook} />;
}
