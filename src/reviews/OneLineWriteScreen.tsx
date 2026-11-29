import { uuid } from 'expo';
import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { KeyboardAvoidingView, Text } from 'react-native';
import { PrimaryButton, Screen, StateView } from '../components';
import { bookOneLine, bookVisibility, hasOneLineConflict, planOneLineSave } from '../domain/reviewRules';
import type { RecordRepository } from '../db/repository';
import type { BookRecord, ReviewRecord } from '../db/schema';
import { useBookReviewVisibility, type ReviewVisibility } from '../my/preferences';
import { confirmDelete } from './CardActions';
import { IconAction } from './ReportRow';
import { removeReviewKeepingVisibility } from './removeReview';
import { useReviewRecords } from './useReviewRecords';
import { BookHeader } from './BookHeader';
import { keyboardBehavior, OneLineField, useEditorExit, VisibilityNotice } from './Editor';
import { reviewStyles as styles } from './styles';

export function OneLineWriteScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { records, retry } = useReviewRecords(id);
    // 감상이 없는 책은 책 상세에서 기기에 저장한 값(없으면 S-81 기본값)을 따른다.
    const defaultVisibility = useBookReviewVisibility(id)?.visibility;
    if (defaultVisibility === undefined) return <Screen title="한줄평"><StateView kind="loading" /></Screen>;
    if (records.kind !== 'ready') return <Screen title="한줄평"><StateView kind={records.kind} onRetry={records.kind === 'error' ? retry : undefined} /></Screen>;
    if (!records.book) return <Screen title="한줄평"><StateView kind="empty" message="책을 찾을 수 없어요. 삭제된 책에는 한줄평을 남길 수 없어요." /></Screen>;
    const reviews = records.reviews.filter(review => !review.conflict);
    const current = bookOneLine(reviews);
    // FR-08 / S-51: 새 한줄평은 책의 공개 범위(감상이 없으면 책별 저장값, 없으면 S-81 기본값)를 따르고, 수정은 기존 공개 범위를 유지한다.
    const visibility = current?.visibility ?? bookVisibility(reviews, defaultVisibility);
    return <OneLineForm key={id} bookId={id} book={records.book} repository={records.repository} current={current} visibility={visibility} />;
}

function OneLineForm({ bookId, book, repository, current, visibility }: {
    bookId: string; book: BookRecord; repository: RecordRepository; current: ReviewRecord | undefined; visibility: ReviewVisibility;
}) {
    // S-51: 한줄평은 책당 하나라 있으면 채워서 고치고, 없을 때만 새 ID로 만든다.
    const [initial] = useState(() => current?.oneLine ?? '');
    // 고칠 감상 ID는 화면을 연 순간에 고정한다. 편집 중 동기화로 목록이 바뀌어도 다른 감상을 고치거나 새로 만들지 않는다.
    const [targetId] = useState(() => current?.id);
    const editing = targetId !== undefined;
    const [text, setText] = useState(initial);
    const [newId] = useState(() => uuid.v4());
    const [error, setError] = useState<string>();
    const [saved, setSaved] = useState(false);
    // #146: 지운 뒤에는 저장한 것처럼 확인 없이 감상 화면으로 돌아간다.
    const [deleted, setDeleted] = useState(false);
    const close = useEditorExit(bookId, text !== initial, saved || deleted);
    const screenTitle = editing ? '한줄평 수정' : '한줄평 쓰기';
    // #146: 빈칸이거나, 수정에서 바뀐 것이 없으면(앞뒤 공백 무시) 저장 버튼을 누를 수 없다.
    const canSave = !saved && !deleted && text.trim() !== '' && !(editing && text.trim() === initial.trim());
    const save = () => {
        let target: ReviewRecord | null | undefined;
        try { target = targetId === undefined ? undefined : repository.reviews.get(targetId); } catch {
            setError('저장하지 못했어요. 기기 저장 공간과 책 상태를 확인하고 다시 시도해 주세요.'); return;
        }
        if (targetId !== undefined && (!target || target.conflict)) {
            setError('고치던 한줄평이 서버 기록과 달라졌거나 삭제됐어요. 닫고 감상 목록에서 확인해 주세요.'); return;
        }
        // #91: 한줄평이 든 충돌 감상이 있으면 해결 전까지 새로 쓰거나 고치지 않는다. 막지 않으면 한줄평이 둘이 된다.
        let locked: boolean;
        try { locked = hasOneLineConflict(repository.reviews.conflicts(bookId)); } catch {
            setError('저장하지 못했어요. 기기 저장 공간과 책 상태를 확인하고 다시 시도해 주세요.'); return;
        }
        if (locked) { setError('동기화 충돌을 먼저 해결하면 한줄평을 저장할 수 있어요. 닫고 감상 목록에서 확인해 주세요.'); return; }
        const plan = planOneLineSave({ text, visibility: target?.visibility ?? visibility }, target ?? undefined);
        if (plan.kind === 'invalid') { setError(plan.message); return; }
        // #91: 바뀐 것이 없으면 DB에 다시 쓰지 않는다. updatedAt·localVersion·syncPending을 두어 대표 한줄평과 동기화에 영향이 없다.
        if (plan.kind === 'unchanged') { setSaved(true); return; }
        try {
            repository.reviews.save({ id: targetId ?? newId, bookId, oneLine: plan.text, body: target?.body ?? null,
                visibility: plan.visibility, publishedAt: target?.publishedAt ?? null });
            setSaved(true);
        } catch { setError('저장하지 못했어요. 기기 저장 공간과 책 상태를 확인하고 다시 시도해 주세요.'); }
    };
    // #146 #91 S-51: 한줄평 삭제는 수정 화면 제목 줄 오른쪽 휴지통에서 확인 뒤 tombstone으로 남긴다. 그 책의 한줄평을 모두 지워 예전 한줄평이 대신 나타나지 않는다.
    // 한줄평이 든 충돌 감상이 있으면 해결 전까지 지우지 않는다. 마지막 감상이면 책 공개 범위를 기기에 남긴다(removeReview).
    const remove = () => confirmDelete(() => {
        try {
            if (hasOneLineConflict(repository.reviews.conflicts(bookId))) { setError('동기화 충돌을 먼저 해결하면 한줄평을 지울 수 있어요. 닫고 감상 목록에서 확인해 주세요.'); return; }
            removeReviewKeepingVisibility(repository, bookId, () => repository.reviews.deleteOneLine(bookId));
            setDeleted(true);
        } catch { setError('삭제하지 못했어요. 동기화 충돌이 있는지 확인하고 다시 시도해 주세요.'); }
    });
    const trash = editing ? <IconAction testID="one-line-delete" round icon="trash-can-outline" label="한줄평 삭제" onPress={remove} /> : undefined;
    // #146 저장 버튼은 화면 맨 밑에 고정해 키보드가 올라오면 키보드 위로 올라온다.
    return <KeyboardAvoidingView behavior={keyboardBehavior} style={styles.container}><Screen title={screenTitle} back={close} action={trash}
        footer={<PrimaryButton label="한줄평 저장" onPress={save} disabled={!canSave} />}>
        {/* #146 감상 화면과 같은 책 정보 줄. 공개 범위는 아래 안내 문구가 알려 주므로 칩은 두지 않는다. 내용과 함께 스크롤된다. */}
        <BookHeader title={book.title} author={book.author} coverUrl={book.coverUrl} />
        <OneLineField value={text} limit={100} onChangeText={setText} />
        <VisibilityNotice visibility={visibility} />
        {error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    </Screen></KeyboardAvoidingView>;
}
