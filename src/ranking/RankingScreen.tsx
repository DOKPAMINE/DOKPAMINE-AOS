import { useState } from 'react';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Alert, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import type { RankingEntry, WeeklyRankingResponse } from '../api/types';
import { Avatar, Screen, StateView } from '../components';
import { rankingTimeLabel } from '../domain/rankingTime';
import {
    aroundEntries, myRankingEntry, myRankingLabel, podiumMedal, rankingRowLabel, rankingWeekRange, splitPodium,
} from '../domain/rankingView';
import { Chip } from '../reviews/Chip';
import { colors, sizes } from '../theme';
import { useWeeklyRanking } from './queries';
import { RankingError } from './RankingError';
import { crownSize, medalColors, pedestalColors, pedestalMinHeight, podiumAvatarSize, ringWidth, styles } from './styles';

type Tab = 'top' | 'around';

/**
 * #159 리뷰: 시상대 자리·목록 행·내 순위 바는 바깥 View 하나(accessible + 라벨)만 읽는다.
 * 안쪽 글자·받침·아이콘은 iOS(accessibilityElementsHidden)·Android(no-hide-descendants) 모두에서 숨겨 두 번 읽지 않게 한다.
 * 바깥 View에 주면 Android에서 자기 자신까지 숨으므로 안쪽 자식마다 준다.
 */
const srHidden = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;
const tabs: { value: Tab; label: string }[] = [{ value: 'top', label: 'Top 30' }, { value: 'around', label: '내 주변' }];

/** #159 정보 아이콘을 누르면 보여 주는 집계 기준. 예전 화면 아래 긴 설명을 옮겼다. */
export const rankingRulesTitle = '랭킹 집계 기준';
export const rankingRulesMessage = [
    '매주 월요일부터 일요일까지 타이머 독서 시간을 하루 최대 180분 집계해요.',
    '수동 기록은 제외해요.',
    '동점이면 먼저 달성한 분이 앞서요.',
    '날짜와 시간은 한국 시간 기준이에요.',
].join('\n');

// S-73 · FR-15. AOS#126: 참여·중단은 설정(S-81)에서 한다. 랭킹 화면은 순위 보기에 집중한다.
// #159 순서: 제목 → 기간 줄(정보 아이콘) → Top 30/내 주변 세그먼트 → 목록(이 칸만 스크롤) → 화면 아래 고정 내 순위 바.
export function RankingScreen() {
    const ranking = useWeeklyRanking();
    const data = ranking.data;
    const [tab, setTab] = useState<Tab>('top');
    const range = data ? rankingWeekRange(data.weekStart) : '';
    return <Screen title="독서왕 랭킹" scroll={false} back={() => router.dismissTo('/(tabs)/lounge')}>
        <View style={styles.meta}>
            <Text testID="ranking-period" style={styles.period}>{range ? `${range} · 타이머 기록 기준` : '타이머 기록 기준'}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={rankingRulesTitle} accessibilityHint="집계 기준을 알려 드려요"
                onPress={() => Alert.alert(rankingRulesTitle, rankingRulesMessage)}
                style={({ pressed }) => [styles.info, pressed && styles.pressed]}>
                <MaterialCommunityIcons name="information-outline" size={sizes.icon * 0.75} color={colors.text.muted} accessible={false} />
            </Pressable>
        </View>
        <RankingTabs value={tab} onChange={setTab} />
        {/* 상태 안내·다시 시도 버튼·목록 모두 이 스크롤 안에 있어 가려지지 않는다. */}
        <ScrollView testID="ranking-scroll" style={styles.listScroll} contentContainerStyle={styles.list}>
            {ranking.isError ? <RankingError error={ranking.error} retry={() => { void ranking.refetch(); }} />
                : !data ? <StateView kind="loading" />
                    : tab === 'top' ? <TopList entries={data.top} /> : <AroundList entries={aroundEntries(data)} />}
        </ScrollView>
        {data && !ranking.isError && <MyRank data={data} />}
    </Screen>;
}

function RankingTabs({ value, onChange }: { value: Tab; onChange: (tab: Tab) => void }) {
    return <View testID="ranking-tabs" accessibilityRole="tablist" style={styles.segments}>
        {tabs.map(tab => {
            const selected = tab.value === value;
            return <Pressable key={tab.value} accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{ selected }}
                onPress={() => onChange(tab.value)}
                style={({ pressed }) => [styles.segment, selected && styles.segmentSelected, pressed && !selected && styles.pressed]}>
                <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{tab.label}</Text>
            </Pressable>;
        })}
    </View>;
}

/** 화면 아래 고정된 내 순위 바. 순위가 없으면 같은 자리에 기존 안내를 보여 준다. */
function MyRank({ data }: { data: WeeklyRankingResponse }) {
    const mine = myRankingEntry(data);
    if (mine) return <View testID="ranking-my-bar" accessible accessibilityLabel={myRankingLabel(mine)} style={styles.bar}>
        <Text {...srHidden} style={styles.barRank}>{mine.rank}</Text>
        <Avatar name={mine.nickname} testID="ranking-my-avatar" />
        <View {...srHidden} style={styles.barWho}>
            <Text style={styles.barName}>{mine.nickname}</Text>
            <Text style={styles.barCaption}>내 순위</Text>
        </View>
        <Text {...srHidden} style={styles.barTime}>{rankingTimeLabel(mine.seconds)}</Text>
    </View>;
    if (!data.participating) return <SettingsNotice message="아직 랭킹에 참여하지 않았어요. 눌러서 설정에서 참여할 수 있어요." />;
    return <View style={styles.notice}>
        <Text style={styles.noticeText}>이번 주 집계된 타이머 독서 시간이 생기면 내 순위를 볼 수 있어요.</Text>
    </View>;
}

/** 참여하지 않은 사람에게 보여 주는 안내. 누르면 설정(S-81)을 연다. */
function SettingsNotice({ message }: { message: string }) {
    return <Pressable accessibilityRole="button" accessibilityLabel={message} accessibilityHint="설정 화면을 열어요"
        onPress={() => router.push('/settings')} style={({ pressed }) => [styles.notice, pressed && styles.pressed]}>
        <Text style={styles.noticeText}>{message}</Text>
    </Pressable>;
}

function TopList({ entries }: { entries: RankingEntry[] }) {
    if (entries.length === 0) return <StateView kind="empty" message="이번 주 순위에 오른 독자가 아직 없어요." />;
    const { podium, rest } = splitPodium(entries);
    return <>
        <Podium entries={podium} />
        {rest.length > 0 && <RankingRows entries={rest} />}
    </>;
}

function AroundList({ entries }: { entries: RankingEntry[] | null }) {
    if (entries === null) return <SettingsNotice message="마이 > 설정에서 랭킹에 참여하면 내 주변 순위를 볼 수 있어요." />;
    if (entries.length === 0) return <StateView kind="empty" message="이번 주 집계된 타이머 독서 시간이 생기면 내 주변 순위를 볼 수 있어요." />;
    // 시상대는 Top 30에서만 보여 주고, 내 주변은 1~3위도 같은 행 모양이다.
    return <RankingRows entries={entries} />;
}

/**
 * Top 30 앞 3명의 시상대. 왼쪽부터 2위·1위·3위 순서로 놓으며, 스크린리더도 화면 순서대로 읽되 각 자리 라벨이 순위로 시작한다.
 * 3명보다 적으면 빈 자리에도 받침과 흐린 빈 원을 두고 "아직 없어요"를 보여 준다.
 */
function Podium({ entries }: { entries: RankingEntry[] }) {
    const order = [1, 0, 2];
    return <View testID="ranking-podium" style={styles.podium}>
        {order.map(position => {
            const entry = entries[position];
            if (!entry) return <EmptyPlace key={position} position={position} />;
            return <PodiumPlace key={entry.userId} entry={entry} position={position} />;
        })}
    </View>;
}

function PodiumPlace({ entry, position }: { entry: RankingEntry; position: number }) {
    const medal = podiumMedal(position) ?? 'bronze';
    const color = medalColors[medal];
    const first = position === 0;
    return <View testID={`ranking-podium-${medal}`} accessible accessibilityLabel={rankingRowLabel(entry)} style={styles.place}>
        {first && <MaterialCommunityIcons {...srHidden} testID="ranking-crown" name="crown" size={crownSize} color={color} style={styles.crown} accessible={false} />}
        <View {...srHidden}>
            <View testID="ranking-podium-ring" style={[styles.ring, { borderColor: color }]}>
                <Avatar name={entry.nickname} size={first ? podiumAvatarSize.first : podiumAvatarSize.other}
                    backgroundColor={colors.surface.card} testID="ranking-podium-avatar" />
            </View>
            <View style={[styles.badge, { backgroundColor: color }]}>
                <Text style={styles.badgeText}>{entry.rank}</Text>
            </View>
        </View>
        <View {...srHidden} testID="ranking-pedestal" style={[styles.pedestal, { minHeight: pedestalMinHeight[medal], backgroundColor: pedestalColors[medal] }]}>
            <Text style={styles.podiumName}>{entry.nickname}</Text>
            <Text style={styles.podiumTime}>{rankingTimeLabel(entry.seconds)}</Text>
        </View>
    </View>;
}

/** 아직 아무도 오르지 않은 시상대 자리. 스크린리더는 "2위 비어 있음"처럼 읽는다. */
function EmptyPlace({ position }: { position: number }) {
    const medal = podiumMedal(position) ?? 'bronze';
    const { fontScale } = useWindowDimensions();
    // 링이 있는 아바타와 같은 바깥 크기
    const size = Math.round((position === 0 ? podiumAvatarSize.first : podiumAvatarSize.other) * Math.max(1, fontScale)) + ringWidth * 2;
    return <View testID="ranking-podium-empty" accessible accessibilityLabel={`${position + 1}위 비어 있음`} style={styles.place}>
        <View {...srHidden} testID="ranking-podium-empty-avatar" style={[styles.emptyAvatar, { width: size, height: size, borderRadius: size / 2 }]} />
        <View {...srHidden} testID="ranking-pedestal" style={[styles.pedestal, { minHeight: pedestalMinHeight[medal], backgroundColor: pedestalColors[medal] }]}>
            <Text style={styles.emptyText}>아직 없어요</Text>
        </View>
    </View>;
}

/** 흰 카드 하나 안의 순위 행들. 내 행은 연한 배경과 "나" 칩으로 표시하고, 스크린리더는 라벨 끝의 "나"로 알린다. */
function RankingRows({ entries }: { entries: RankingEntry[] }) {
    return <View testID="ranking-rows" style={styles.rows}>
        {entries.map((entry, index) => <View key={entry.userId} testID="ranking-row" accessible accessibilityLabel={rankingRowLabel(entry)}
            style={[styles.row, index > 0 && styles.rowDivider, entry.me && styles.rowMine]}>
            <Text {...srHidden} style={styles.rowRank}>{entry.rank}</Text>
            {/* 내 행은 sandSoft 배경이라 아바타 안쪽을 흰색으로 채워 묻히지 않게 한다. */}
            <Avatar name={entry.nickname} backgroundColor={entry.me ? colors.surface.card : undefined} testID="ranking-row-avatar" />
            {/* 닉네임과 "나" 칩을 한 묶음으로 세로 가운데에 두어 칩이 닉네임 바로 오른쪽에 붙는다. */}
            <View {...srHidden} testID="ranking-row-name" style={styles.rowNameBox}>
                <Text style={[styles.rowName, entry.me && styles.rowNameMine]}>{entry.nickname}</Text>
                {entry.me && <View testID="ranking-mine-chip-box" style={styles.rowChip}><Chip text="나" backgroundColor={colors.surface.card} testID="ranking-mine-chip" /></View>}
            </View>
            <Text {...srHidden} style={styles.rowTime}>{rankingTimeLabel(entry.seconds)}</Text>
        </View>)}
    </View>;
}
