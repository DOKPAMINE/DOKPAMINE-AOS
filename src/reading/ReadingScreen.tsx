import { useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Alert, Modal, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { PrimaryButton, Screen, SecondaryButton, StateView } from '../components';
import { readingPercent } from '../domain/homeBooks';
import { parseEndPage, readingDisplayPage } from '../domain/pageRules';
import { readingProgress } from '../domain/readingProgress';
import { readingCheckDue, timerTimeLabel } from '../domain/timerFlow';
import { elapsedMs } from '../domain/timerState';
import { LikedCover } from '../my/LikedCover';
import { colors, radii, sizes, spacing, typography } from '../theme';
import { useReadingTimer } from './useReadingTimer';

// #142 S-41 표지 너비. 높이는 LikedCover가 1.5배로 맞춘다.
const COVER_WIDTH = Math.round(sizes.minTouch * 2.5);

export default function ReadingScreen() {
    const { bookId } = useLocalSearchParams<{ bookId?: string }>();
    const reading = useReadingTimer(bookId);
    const [confirmation, setConfirmation] = useState<'reread' | 'complete' | null>(null);
    const [pageError, setPageError] = useState<string | null>(null);
    const { book, draft, saved, now } = reading;
    const home = () => router.dismissTo('/(tabs)');
    const savedBookId = reading.saved ? reading.draft?.timer.bookId : undefined;
    const prompted = useRef(false);
    // #142 S-45·S-50: 저장에 성공하면 바로 감상으로 가지 않고 알림창으로 묻는다. 한 번만 띄운다.
    useEffect(() => {
        if (!savedBookId || prompted.current) return;
        prompted.current = true;
        Alert.alert('독서 기록을 저장했어요', '지금 감상을 남길까요?', [
            // 나중에: 독서 화면에 오기 전 화면으로, 없으면 홈으로 간다.
            { text: '나중에', style: 'cancel', onPress: () => { if (router.canGoBack()) router.back(); else router.dismissTo('/(tabs)'); } },
            { text: '감상 쓰기', onPress: () => router.replace({ pathname: '/book/[id]/review', params: { id: savedBookId } }) },
        ], { cancelable: false });
    }, [savedBookId]);
    if (reading.loadError) return <Screen title="독서 시작" back={home}><StateView kind="error" message="타이머를 불러오지 못했어요. 저장된 기록을 보존하고 있어요." onRetry={reading.retry} /></Screen>;
    if (!reading.ready) return <Screen title="독서 시작" back={home}><StateView kind="loading" /></Screen>;
    if (!book) return <Screen title="독서 시작" back={home}>{reading.notice && <Text style={styles.secondary}>{reading.notice}</Text>}<StateView kind="empty" message="책을 찾을 수 없어요. 책장에서 읽을 책을 선택해 주세요." /></Screen>;

    const timer = draft?.timer;
    const finished = timer?.finishedAtMs !== null && timer !== undefined;
    const paused = timer?.runningSinceMs === null;
    const checkDue = Boolean(draft && !saved && readingCheckDue(draft.timer, draft.confirmedChecks, now));
    const title = confirmation === 'complete' && book.status !== 'DONE' ? '완독하셨나요?' : finished ? '오늘 읽은 만큼' : timer ? paused ? '잠깐 쉬는 중이에요' : '독서 측정 중' : '독서 시작';
    const save = () => {
        if (!timer) return;
        const result = parseEndPage(timer.endPageDraft, timer.startPage, book.totalPages);
        if (result.kind === 'invalid') { setPageError(result.message); return; }
        setPageError(null);
        if (result.kind === 'reread') { setConfirmation('reread'); return; }
        // #63: 마지막 쪽이 아니어도 완독을 고를 수 있게 항상 확인 화면을 보여 준다.
        setConfirmation('complete');
    };

    // #140 홈으로 가는 버튼은 제목 줄 < 버튼 하나로 둔다. 타이머는 시각 기반이라 나가도 그대로 이어진다.
    // #66: 독서 중에는 지금 읽는 쪽, 없으면 시작 쪽으로 진행을 보여 준다.
    const currentPage = timer ? readingDisplayPage(timer.endPageDraft, timer.startPage, book.totalPages) : book.currentPage;
    const progress = readingProgress(currentPage, book.totalPages);
    const percent = readingPercent(currentPage, book.totalPages);
    const time = timer ? timerTimeLabel(elapsedMs(timer, now)) : '';

    return <Screen title={title} back={home}>
        {/* #142 S-41: 표지 → 제목·저자 → 시간 → 진행 → 쪽 입력 → 버튼 순서로 가운데 정렬한다. */}
        <View style={styles.hero}>
            <View style={styles.coverShadow}><View style={styles.coverClip}><LikedCover uri={book.coverUrl} width={COVER_WIDTH} /></View></View>
            <View style={styles.bookText}>
                <Text style={styles.book}>{book.title}</Text>
                <Text style={styles.author}>{book.author}</Text>
            </View>
        </View>
        {draft && bookId && draft.timer.bookId !== bookId && <Text style={[styles.secondary, styles.center]}>진행 중이던 책의 독서를 이어서 보여 드려요.</Text>}
        {timer && <View style={styles.timerBlock}>
            <Text style={styles.secondary}>오늘 독서한 시간</Text>
            {/* 글자를 크게 설정해도 한 줄 안에서 줄어들어 잘리지 않는다. */}
            <Text accessibilityLabel={`독서 시간 ${time}`} numberOfLines={1} adjustsFontSizeToFit style={styles.time}>{time}</Text>
            {!finished && <StatusChip paused={paused} />}
        </View>}
        <View style={styles.progress}>
            <View accessible accessibilityRole="progressbar" accessibilityLabel="독서 진행"
                accessibilityValue={{ min: 0, max: 100, now: percent, text: `${percent}%, ${progress.label}` }} style={styles.track}>
                <View style={[styles.fill, { width: `${progress.ratio * 100}%` }]} />
            </View>
            <View style={styles.progressRow}>
                <Text style={styles.caption}>{`${progress.label} · ${percent}%`}</Text>
                {timer && <Text style={styles.caption}>{`시작한 쪽 ${timer.startPage}쪽`}</Text>}
            </View>
        </View>
        {reading.notice && <Text style={styles.secondary}>{reading.notice}</Text>}
        {reading.error && <StateView kind="error" message={reading.error} />}
        {pageError && <View accessibilityRole="alert"><Text style={styles.error}>페이지를 확인해 주세요</Text><Text style={styles.error}>{pageError}</Text></View>}

        {/* S-40: 지난 쪽 자동 입력, 수정 가능 */}
        {!timer && <><PageField label="시작 쪽" value={reading.startPage} onChange={reading.setStartPage} /><Text style={styles.secondary}>지난번 읽은 쪽을 넣어 두었어요. 다른 쪽부터 읽으셔도 괜찮아요.</Text><PrimaryButton label="독서 시작" onPress={reading.start} /></>}

        {/* S-41·42: 일시정지에서도 마치기와 재개만 제공하며 기록은 버리지 않는다. */}
        {timer && !finished && !saved && <><PageField label="지금 읽는 쪽 (선택)" value={timer.endPageDraft} onChange={reading.setEndPage} />
            <View style={styles.actions}>
                <View style={styles.action}><PrimaryButton label={paused ? '계속 읽기' : '잠깐 쉬기'} onPress={paused ? reading.resume : reading.pause} /></View>
                <View style={styles.action}><SecondaryButton label="마치기" onPress={reading.finish} /></View>
            </View></>}

        {/* S-43·44·E-02 */}
        {timer && finished && !saved && confirmation === null && <><PageField label="마지막으로 읽은 쪽 (선택)" value={timer.endPageDraft} onChange={text => { setPageError(null); reading.setEndPage(text); }} /><Text style={styles.secondary}>빈칸으로 두시면 독서 시간만 저장해요.</Text><PrimaryButton label="저장" onPress={save} /></>}
        {!saved && confirmation === 'reread' && <><Text style={styles.body}>시작 쪽보다 앞쪽을 입력하셨어요. 되돌아 읽은 기록으로 저장할까요? 읽은 쪽수는 0쪽으로 집계해요.</Text><PrimaryButton label="되돌아 읽기로 저장" onPress={() => reading.save(false)} /><SecondaryButton label="쪽 다시 입력" onPress={() => setConfirmation(null)} /></>}
        {!saved && confirmation === 'complete' && <><Text style={styles.body}>{book.status === 'DONE' ? '이미 완독한 책이에요. 완독 상태를 유지하고 기록을 저장해요.' : '이 책을 완독하셨나요? 마지막 쪽까지 읽지 않으셨어도 완독으로 저장할 수 있어요.'}</Text>{book.status === 'DONE' ? <PrimaryButton label="기록 저장" onPress={() => reading.save(true)} /> : <><PrimaryButton label="완독으로 저장" onPress={() => reading.save(true)} /><SecondaryButton label="기록 저장" onPress={() => reading.save(false)} /></>}<SecondaryButton label="쪽 다시 입력" onPress={() => setConfirmation(null)} /></>}

        {/* S-46 / NFR-08: 알림 권한과 독립된 앱 안 대화상자 */}
        <Modal visible={checkDue} animationType="none" onRequestClose={() => reading.confirmCheck(false)}>
            <Screen title="계속 읽고 계신가요?">
                <Text style={styles.body}>90분 동안 읽으셨어요. 확인하시는 동안 타이머를 잠시 멈췄어요.</Text>
                <PrimaryButton label="계속 읽고 있어요" onPress={() => reading.confirmCheck(true)} />
                <SecondaryButton label="잠깐 쉴게요" onPress={() => reading.confirmCheck(false)} />
            </Screen>
        </Modal>
    </Screen>;
}

/** #142 S-41·42 읽는 중/쉬는 중 상태 칩. 색만이 아니라 아이콘 모양과 글자로 구분한다. */
function StatusChip({ paused }: { paused: boolean }) {
    const label = paused ? '쉬는 중' : '읽는 중';
    return <View accessible accessibilityLabel={`상태 ${label}`} style={styles.chip}>
        <Ionicons name={paused ? 'pause' : 'play'} size={typography.caption.fontSize} color={colors.text.muted} accessible={false} />
        <Text style={styles.chipLabel}>{label}</Text>
    </View>;
}

/** 쪽 입력 한 줄. 글자를 크게 설정해 한 줄에 들어가지 않으면 입력칸이 아래 줄로 내려간다. */
function PageField({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
    return <View style={styles.field}><Text style={[styles.body, styles.fieldLabel]}>{label}</Text><TextInput accessibilityRole="none" accessibilityLabel={label} keyboardType="number-pad" value={value} onChangeText={onChange} style={styles.input} /></View>;
}

const styles = StyleSheet.create({
    hero: { alignItems: 'center', gap: spacing.lg },
    // 그림자는 바깥 칸, 둥근 모서리 자르기는 안쪽 칸이 맡는다(overflow가 그림자를 자르지 않게).
    coverShadow: { borderRadius: radii.button, backgroundColor: colors.surface.card, elevation: spacing.xs,
        shadowColor: colors.brand.espresso, shadowOpacity: 0.15, shadowRadius: spacing.sm, shadowOffset: { width: 0, height: spacing.xs } },
    coverClip: { borderRadius: radii.button, overflow: 'hidden' },
    bookText: { alignItems: 'center', gap: spacing.xs },
    book: { ...typography.title, color: colors.brand.espresso, textAlign: 'center' },
    author: { ...typography.bodySmall, color: colors.text.muted, textAlign: 'center' },
    center: { textAlign: 'center' },
    body: { ...typography.body, color: colors.brand.espresso },
    secondary: { ...typography.bodySmall, color: colors.text.muted },
    caption: { ...typography.caption, color: colors.text.muted, fontVariant: ['tabular-nums'] },
    timerBlock: { alignItems: 'center', gap: spacing.xs },
    time: { ...typography.display, color: colors.brand.espresso, fontVariant: ['tabular-nums'], textAlign: 'center' },
    chip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.xs,
        borderRadius: radii.pill, backgroundColor: colors.surface.chip },
    chipLabel: { ...typography.caption, color: colors.text.muted },
    progress: { gap: spacing.sm },
    track: { height: spacing.sm, borderRadius: radii.pill, backgroundColor: colors.brand.sand, overflow: 'hidden' },
    fill: { height: '100%', borderRadius: radii.pill, backgroundColor: colors.text.muted },
    progressRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.sm },
    actions: { flexDirection: 'row', gap: spacing.md },
    action: { flex: 1 },
    error: { ...typography.bodySmall, color: colors.state.error },
    field: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    fieldLabel: { flexShrink: 1 },
    input: { ...typography.body, color: colors.brand.espresso, backgroundColor: colors.surface.card, minHeight: sizes.minTouch, minWidth: sizes.button * 2,
        padding: spacing.md, borderWidth: 1, borderColor: colors.line.border, borderRadius: radii.small, textAlign: 'center' },
});
