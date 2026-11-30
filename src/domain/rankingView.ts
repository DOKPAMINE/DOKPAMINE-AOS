import type { RankingEntry, WeeklyRankingResponse } from '../api/types';
import { rankingTimeLabel } from './rankingTime';

/** S-73 · #159: Top 30 시상대 1~3번째 자리의 메달 색 이름. 4번째부터는 없다. */
export type PodiumMedal = 'gold' | 'silver' | 'bronze';
const medals: readonly PodiumMedal[] = ['gold', 'silver', 'bronze'];

/** S-73 · #159: 목록 안 0부터 센 자리(서버 정렬 순서)의 메달. 동점 처리는 서버 순서를 그대로 따른다. */
export function podiumMedal(position: number): PodiumMedal | null {
    return medals[position] ?? null;
}

/**
 * S-73 · #159 Top 30을 시상대(앞 3명)와 나머지 행으로 나눈다. 서버가 준 순서를 바꾸지 않으며,
 * 3명보다 적으면 있는 사람만 시상대에 오른다.
 */
export function splitPodium(entries: RankingEntry[]): { podium: RankingEntry[]; rest: RankingEntry[] } {
    return { podium: entries.slice(0, medals.length), rest: entries.slice(medals.length) };
}

/** S-73 · #159 집계 주(월~일)를 "11월 2일 ~ 11월 8일"로 보여 준다. 날짜 형식이 아니면 빈 문자열이다. */
export function rankingWeekRange(weekStart: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(weekStart);
    if (!match) return '';
    const start = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    if (Number.isNaN(start.getTime())) return '';
    const end = new Date(start.getTime() + 6 * 24 * 60 * 60 * 1000);
    const label = (date: Date) => `${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일`;
    return `${label(start)} ~ ${label(end)}`;
}

/** S-73: 이번 주 내 순위 항목. Top 30과 주변 30명 중 `me`인 항목이며, 참여하지 않았거나 기록이 없으면 null이다. */
export function myRankingEntry(data: WeeklyRankingResponse): RankingEntry | null {
    return data.top.find(entry => entry.me) ?? data.around.find(entry => entry.me) ?? null;
}

/**
 * S-73 · AOS#126 [내 주변] 탭 목록.
 * - 참여하지 않았으면 null(참여 안내를 보여 준다).
 * - 서버가 주변 30명을 주면(31위 이하) 그대로 쓴다.
 * - 30위 이내면 서버가 `around=[]`를 주므로 Top 30을 쓴다.
 * - 참여했지만 이번 주 기록이 없으면 빈 목록이다.
 */
export function aroundEntries(data: WeeklyRankingResponse): RankingEntry[] | null {
    if (!data.participating) return null;
    if (data.around.length > 0) return data.around;
    return data.top.some(entry => entry.me) ? data.top : [];
}

/** S-73: 스크린리더가 한 줄을 "1위, 닉네임, 3시간 20분, 나"처럼 읽는다. 시상대 자리도 같은 라벨이다. */
export function rankingRowLabel(entry: RankingEntry): string {
    return [`${entry.rank}위`, entry.nickname, rankingTimeLabel(entry.seconds), ...(entry.me ? ['나'] : [])].join(', ');
}

/** S-73: 고정된 내 순위 줄은 "내 순위"로 시작하므로 끝에 "나"를 다시 붙이지 않는다. */
export function myRankingLabel(entry: RankingEntry): string {
    return ['내 순위', `${entry.rank}위`, entry.nickname, rankingTimeLabel(entry.seconds)].join(', ');
}
