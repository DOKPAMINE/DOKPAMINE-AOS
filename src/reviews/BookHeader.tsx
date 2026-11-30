import { Text, View } from 'react-native';
import type { ReviewRecord } from '../db/schema';
import { bookVisibility } from '../domain/reviewRules';
import { LikedCover } from '../my/LikedCover';
import { useBookReviewVisibility } from '../my/preferences';
import { sizes } from '../theme';
import { Chip, mineChipText } from './Chip';
import { reviewStyles as styles } from './styles';

type Visibility = ReviewRecord['visibility'];
const visibilityText = (visibility: Visibility) => visibility === 'PUBLIC' ? '공개' : '비공개';

/**
 * #146 FR-08: 책의 감상 공개 범위. 책 상세(S-31) "감상 공개" 스위치와 같은 규칙(bookVisibility)이라 스위치와 늘 같은 값이다.
 * 감상(충돌 제외)이 있으면 감상들로 정하고(모두 공개일 때만 공개), 없으면 기기의 책별 저장값, 그것도 없으면 S-81 기본값을 쓴다.
 * 공개 범위가 섞인 책은 기존 규칙대로 비공개로 보이며, 하나로 맞추는 일은 MixedVisibilityPrompt가 한다.
 * 기기 저장값을 읽는 동안에는 undefined다.
 */
export function useBookVisibility(bookId: string, reviews: readonly ReviewRecord[] | undefined): Visibility | undefined {
    const stored = useBookReviewVisibility(bookId);
    if (!stored || !reviews) return undefined;
    return bookVisibility(reviews.filter(review => !review.conflict), stored.visibility);
}

/**
 * #146 S-50 감상·독후감 상세 맨 위의 책 정보 한 줄. 작은 표지(둥근 모서리 + 얇은 테두리)와 제목·저자를 세로 가운데로 맞춘다.
 * 제목(굵게)·저자 아래 줄에 책의 공개/비공개 칩을 한 번만 둔다(공개 범위는 책 단위). 큰 글자에서는 제목이 여러 줄로 늘어난다.
 * 표지가 없거나 못 불러오면 책 아이콘 칸이다(LikedCover). 표지는 꾸밈이라 보조 기술에서 숨긴다.
 * #148 라운지·좋아요한 감상도 같은 줄을 쓰고, 다른 사람 감상이면 저자 아래에 작성자 닉네임(byline)을 둔다.
 */
export function BookHeader({ title, author, coverUrl, visibility, byline, mine = false, header = false, testID = 'review-book' }: {
    title: string; author?: string | null; coverUrl?: string | null; visibility?: Visibility;
    /** #148 라운지(S-72·S-76)의 작성자 닉네임. 저자 아래 줄에 보인다. */
    byline?: string;
    /** #148 byline이 내 닉네임이면 true. 닉네임 오른쪽에 "내 감상" 칩을 둔다. */
    mine?: boolean;
    /** #148 화면 안 묶음 제목이면 true(스크린리더 제목). */
    header?: boolean;
    testID?: string;
}) {
    return <View testID={testID} style={styles.bookRow}>
        <View testID="review-book-cover" style={styles.cover}>
            <LikedCover key={coverUrl ?? 'none'} uri={coverUrl} width={sizes.minTouch} />
        </View>
        <View testID={`${testID}-text`} style={styles.bookText}>
            <Text accessibilityRole={header ? 'header' : undefined} style={styles.bookTitle}>{title}</Text>
            {author ? <Text style={styles.meta}>{author}</Text> : null}
            {byline ? <View style={styles.reportTitleRow}>
                <Text testID="review-book-byline" accessibilityLabel={`작성자 ${byline}`} style={styles.byline}>{byline}</Text>
                {mine && <Chip testID="mine-chip" text={mineChipText} />}
            </View> : null}
            {visibility && <Chip testID="visibility-chip" label={`감상 ${visibilityText(visibility)}`} text={visibilityText(visibility)} />}
        </View>
    </View>;
}
