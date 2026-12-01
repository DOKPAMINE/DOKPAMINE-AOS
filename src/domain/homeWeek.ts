import { DAY_MS, parseDate } from './kstDate';
import { readingDays } from './readingSummary';
import type { ReadingSession, StatisticsBook } from './readingTypes';

/** S-10: 홈 이번 주 칸의 요일 이름(월요일부터) */
export const WEEKDAY_LABELS = ['월', '화', '수', '목', '금', '토', '일'] as const;

/** S-10: 홈 이번 주 칸 하루 */
export interface HomeWeekDay {
    /** YYYY-MM-DD (KST) */
    readonly date: string;
    readonly label: (typeof WEEKDAY_LABELS)[number];
    /** 그날 합계가 10분 이상인 "읽은 날"인가(연속 독서일과 같은 기준) */
    readonly read: boolean;
    readonly today: boolean;
    /** 오늘보다 뒤의 날. 아직 오지 않은 날이라 읽은 날로 보지 않는다. */
    readonly future: boolean;
}

/**
 * FR-05 / S-10: 이번 주(KST 월요일~일요일) 7일이 각각 "읽은 날"인지 돌려준다.
 * 읽은 날 판단은 홈·마이 연속 독서일과 같은 readingDays(하루 합계 10분 이상, 삭제한 기록·책 제외)를 쓴다.
 * 기기 시각이 틀려 오늘보다 뒤 날짜에 저장된 기록은 읽은 날로 표시하지 않는다.
 */
export function homeWeekDays(
    sessions: readonly ReadingSession[], books: readonly Pick<StatisticsBook, 'id' | 'deleted'>[], today: string,
): HomeWeekDay[] {
    const todayMs = parseDate(today);
    if (todayMs === null) throw new RangeError('날짜는 YYYY-MM-DD 형식의 유효한 날짜여야 해요.');
    const mondayMs = todayMs - ((new Date(todayMs).getUTCDay() + 6) % 7) * DAY_MS;
    const days = readingDays(sessions, books);
    return WEEKDAY_LABELS.map((label, index) => {
        const ms = mondayMs + index * DAY_MS;
        const date = new Date(ms).toISOString().slice(0, 10);
        const future = ms > todayMs;
        return { date, label, read: !future && days.has(date), today: ms === todayMs, future };
    });
}
