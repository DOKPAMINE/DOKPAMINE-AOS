import type { RecordRepository } from '../db/repository';
import { visibilityToKeepAfterDelete } from '../domain/reviewRules';
import { saveBookVisibilityForCurrentUser } from '../my/preferences';

/**
 * #91 FR-08: 감상(한줄평·독후감)을 지운다. 삭제는 저장소의 tombstone으로 남겨 동기화한다.
 * 마지막 감상을 지우면 지우기 직전의 책 공개 범위를 기기의 책별 값으로 남긴다.
 * 감상이 없는 책은 이 값(없으면 S-81 기본값)을 따르므로, 남기지 않으면 기본값이 바뀔 때 그 책의 공개 범위도 바뀐다.
 * #146 감상 화면(한줄평)과 독후감 상세 화면이 함께 쓴다. 삭제가 실패하면 예외를 그대로 던진다.
 */
export function removeReviewKeepingVisibility(repository: RecordRepository, bookId: string, work: () => void) {
    const active = () => repository.reviews.list({ bookId }).filter(review => !review.conflict);
    const before = active();
    work();
    const keep = visibilityToKeepAfterDelete(before, active());
    // 감상 삭제는 이미 저장됐고, 이 값은 다음 감상의 공개 범위를 위한 기기 저장값일 뿐이라 실패해도 무시한다(#89의 책별 저장과 같다).
    // 실패하면 그 책의 다음 감상은 S-81 기본값을 따른다.
    if (keep) void saveBookVisibilityForCurrentUser(bookId, keep).catch(() => { /* 감상 삭제는 이미 저장됐다. */ });
}
