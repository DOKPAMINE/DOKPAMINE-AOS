import { router } from 'expo-router';
import type { FeedItem } from '../api/types';
import { likeTotalLabel } from '../domain/loungeRules';
import { mineChipText } from '../reviews/Chip';
import { ReportCard } from '../reviews/ReportRow';
import { LikeCount } from './LikeButton';

/**
 * S-71: userBookId가 없는 예전 응답의 감상 하나. #148 감상 화면과 같은 카드(닉네임 → 감상 앞부분 1줄)이고
 * 오른쪽 아래에 좋아요 수를 하트로 보여 준다(여기서는 누를 수 없고, 누르면 상세에서 추천한다).
 * #148 FR-09 사람 줄과 같이 감상 하나의 좋아요가 곧 그 사람의 합계이고, 0이면 빈 하트(muted)다.
 */
export function ReviewRow({ item }: { item: FeedItem }) {
    const text = (item.oneLine || item.body || '').trim();
    return <ReportCard testID="lounge-review-row" title={item.nickname} badge={item.mine ? mineChipText : undefined} preview={text}
        label={`${item.bookTitle} · ${item.nickname}님의 감상 보기${item.mine ? `, ${mineChipText}` : ''}, ${likeTotalLabel(item.likeCount)}`}
        onPress={() => router.push({ pathname: '/lounge/[id]', params: { id: item.id } })}
        trailing={<LikeCount count={item.likeCount} liked={item.likeCount > 0} />} />;
}
