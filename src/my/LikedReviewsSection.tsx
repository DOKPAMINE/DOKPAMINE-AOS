import { Fragment, useCallback, type ReactNode } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import type { LikedBookGroup } from '../api/types';
import { StateView } from '../components';
import { likedPeopleSummary, likedPreviewLabel, likedTotalCount } from '../domain/likedReviews';
import { LikeCount } from '../lounge/LikeButton';
import { colors, sizes, spacing } from '../theme';
import { LikedCover } from './LikedCover';
import { LikedError } from './LikedError';
import { refetchLikedPreview, useLikedPreview } from './likedQueries';
import { likedStyles } from './likedStyles';

const openList = () => router.push('/liked-reviews');
const hidden = { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;
/** 미리보기 표지 40×56 */
const COVER_WIDTH = spacing.xxl + spacing.sm;
const COVER_HEIGHT = spacing.xxl + spacing.xl;

/**
 * #132 FR-09 S-80 "좋아요한 감상". "나의 독서" 카드 밖 섹션이다.
 * 카드 밖 제목 줄(제목 + "전체 보기 ›") 아래 흰 카드 하나에 최근 책 묶음 3개를 얇은 구분선으로 나눈 줄로 보여 주고,
 * 줄이나 "전체 보기"를 누르면 전체 목록을 연다. 비어 있으면 안내만 보이고 "전체 보기"는 숨긴다. 마이 탭에 들어올 때마다 다시 받는다.
 */
export function LikedReviewsSection() {
    const client = useQueryClient();
    const preview = useLikedPreview();
    useFocusEffect(useCallback(() => { void refetchLikedPreview(client); }, [client]));
    const items = preview.data?.items ?? [];
    const showItems = !preview.isError && !preview.isPending && items.length > 0;
    const retry = () => { void preview.refetch(); };
    let body: ReactNode;
    if (preview.isError) body = <View style={likedStyles.cardState}><LikedError error={preview.error} retry={retry} restart={retry} /></View>;
    else if (preview.isPending) body = <View style={likedStyles.cardState}><StateView kind="loading" /></View>;
    else if (items.length === 0) body = <View style={likedStyles.cardState}><StateView kind="empty" message="아직 좋아요한 감상이 없어요." /></View>;
    else body = items.map((group, index) => <Fragment key={group.bookKey}>
        {index > 0 && <View testID="my-liked-divider" {...hidden} style={likedStyles.rowDivider} />}
        <PreviewRow group={group} />
    </Fragment>);
    return <View testID="my-section-liked" style={likedStyles.section}>
        <View style={likedStyles.sectionHeader}>
            <Text accessibilityRole="header" style={likedStyles.sectionTitle}>좋아요한 감상</Text>
            {showItems && <Pressable testID="my-liked-see-all" accessibilityRole="button" accessibilityLabel="좋아요한 감상 전체 보기"
                onPress={openList} style={({ pressed }) => [likedStyles.seeAll, pressed && likedStyles.pressed]}>
                <Text style={likedStyles.seeAllText}>전체 보기</Text>
                <MaterialCommunityIcons name="chevron-right" size={Math.round(sizes.icon * 0.75)} color={colors.text.muted} {...hidden} />
            </Pressable>}
        </View>
        <View testID="my-liked-card" style={likedStyles.card}>{body}</View>
    </View>;
}

/**
 * 미리보기 한 줄: 작은 표지(40×56, 얇은 테두리) + 책 제목(1줄 말줄임) / 닉네임("첫 사람 외 N명") + 오른쪽 하트·개수 + ›.
 * 줄 전체가 하나의 버튼이고 "어린 왕자, 하늘님 외 1명, 좋아요 3개, 좋아요한 감상 전체 보기"로 읽는다. 표지·하트·›는 꾸밈이라 숨긴다.
 */
function PreviewRow({ group }: { group: LikedBookGroup }) {
    const people = likedPeopleSummary(group.people);
    return <Pressable testID="my-liked-row" accessibilityRole="button" accessibilityLabel={likedPreviewLabel(group)} onPress={openList}
        style={({ pressed }) => [likedStyles.row, pressed && likedStyles.pressed]}>
        <View {...hidden}>
            <LikedCover key={group.coverUrl ?? 'none'} uri={group.coverUrl} width={COVER_WIDTH} height={COVER_HEIGHT} bordered />
        </View>
        <View style={likedStyles.rowText}>
            <Text numberOfLines={1} style={likedStyles.rowTitle}>{group.bookTitle}</Text>
            {people ? <Text style={likedStyles.rowMeta}>{people}</Text> : null}
        </View>
        <LikeCount testID="my-liked-count" count={likedTotalCount(group.people)} liked />
        <MaterialCommunityIcons name="chevron-right" size={Math.round(sizes.icon * 0.75)} color={colors.text.muted} {...hidden} />
    </Pressable>;
}
