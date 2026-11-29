import type { RecordRepository } from '../db/repository';
import { parseEndPage } from '../domain/pageRules';
import { completeReading } from '../domain/shelfRules';
import { toTimerSession, type TimerState } from '../domain/timerState';

/** FR-02·03 / S-45: 세션 UUID로 재시도를 멱등 처리한다. 호출자는 DB 트랜잭션으로 감싼다. */
export function saveReading(repository: RecordRepository, timer: TimerState, complete: boolean, now: number) {
    const existing = repository.sessions.get(timer.sessionId, true);
    if (existing) {
        if (existing.deleted || existing.bookId !== timer.bookId) throw new Error('저장할 기록을 확인해 주세요.');
        // #144: 기록은 이미 저장됐고 완독으로 다시 저장하면 세션은 그대로 두고 완독만 반영한다.
        const saved = complete ? repository.books.get(timer.bookId) : null;
        if (saved && saved.status !== 'DONE') repository.books.save(completeReading(saved, timer.finishedAtMs!));
        return existing;
    }
    const book = repository.books.get(timer.bookId);
    if (!book) throw new Error('책을 찾을 수 없어요.');
    const page = parseEndPage(timer.endPageDraft, timer.startPage, book.totalPages);
    if (page.kind === 'invalid') throw new Error(page.message);
    // #66: 마지막 쪽을 비워 두면 시작 쪽을 현재 쪽으로 저장한다. 완독한 책은 아래에서 현재 쪽을 유지한다.
    const result = toTimerSession(timer, page, timer.startPage, now);
    const nextBook = { ...book, currentPage: book.status === 'DONE' ? book.currentPage : result.currentPage, status: book.status === 'WANT' ? 'READING' as const : book.status };
    repository.books.save(complete ? completeReading(nextBook, timer.finishedAtMs!) : nextBook);
    return repository.sessions.save(result.session);
}
