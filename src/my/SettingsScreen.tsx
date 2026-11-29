import { useRef, useState, type PropsWithChildren, type ReactNode } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Alert, Linking, Pressable, Switch, Text, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { isOnline } from '../api/connectivity';
import { Card, Screen, SecondaryButton, StateView } from '../components';
import { RankingError } from '../ranking/RankingError';
import { useParticipation } from '../ranking/queries';
import { colors, sizes } from '../theme';
import { AccountSetting } from './AccountSetting';
import { reviewPreferences, type ReviewVisibility } from './preferences';
import { useMyProfile } from './useMyProfile';
import { permissionLabels, usePermissions, type PermissionStatus } from './usePermissions';
import { styles } from './styles';
import { settingsStyles, verticalHitSlop } from './settingsStyles';

/**
 * FR-15 · #134: 랭킹 참여·중단은 화면 이동(S-74·S-75) 없이 확인 알림창으로 묻는다.
 * 문구는 S-74(닉네임·순위·독서 시간 공개, 언제든 중단)와 S-75(순위에서 빠짐, 개인 기록 유지)의 내용을 담는다.
 */
const participationPrompts = {
    on: { title: '랭킹에 참여할까요?', message: '이번 주 타이머 독서 시간·순위와 닉네임이 다른 사용자에게 보여요. 언제든 끌 수 있어요.', confirm: '참여하기' },
    off: { title: '랭킹 참여를 그만할까요?', message: '랭킹에서 내 이름이 빠져요. 저장한 독서 기록은 그대로예요. 다시 켜면 다시 보여요.', confirm: '그만하기' },
} as const;

export function SettingsScreen() {
    const { signOut } = useAuth();
    const { state: account, retry, update } = useMyProfile();
    const permissions = usePermissions();
    const participation = useParticipation(update);
    const [offline, setOffline] = useState(false);
    const [error, setError] = useState<string>();
    const [checking, setChecking] = useState(false);
    const checkingRef = useRef(false);
    const [leaving, setLeaving] = useState(false);
    const leavingRef = useRef(false);
    const changeParticipation = async (optIn: boolean) => {
        if (checkingRef.current || participation.pending) return;
        checkingRef.current = true;
        setChecking(true);
        try {
            // ADR-0003: 연결을 먼저 확인하고 오프라인이면 묻지도 요청하지도 않는다.
            if (!await isOnline()) { setOffline(true); return; }
            setOffline(false);
            participation.reset();
            const prompt = optIn ? participationPrompts.on : participationPrompts.off;
            // 스위치는 서버가 돌려준 참여 상태만 따르므로 취소하거나 실패하면 원래 위치 그대로다.
            Alert.alert(prompt.title, prompt.message, [
                { text: '취소', style: 'cancel' },
                { text: prompt.confirm, onPress: () => participation.submit(optIn) },
            ]);
        } finally { checkingRef.current = false; setChecking(false); }
    };
    const confirmSignOut = () => {
        if (leavingRef.current) return;
        Alert.alert('로그아웃할까요?', '이 기기의 개인 독서 기록은 보존돼요. 전송 대기 기록은 다시 로그인하면 동기화돼요.', [
            { text: '취소', style: 'cancel' },
            { text: '로그아웃', onPress: () => {
                if (leavingRef.current) return;
                leavingRef.current = true;
                setLeaving(true);
                // AuthProvider의 상태 변경으로 Protected 설정 화면이 닫히고 인증 화면이 열린다.
                void signOut().catch(() => { setError('로그아웃하지 못했어요. 다시 시도해 주세요.'); })
                    .finally(() => { leavingRef.current = false; setLeaving(false); });
            } },
        ]);
    };
    const openSystemSettings = () => {
        void Linking.openSettings().catch(() => setError('시스템 설정을 열지 못했어요. 기기 설정에서 독파민을 찾아 주세요.'));
    };
    const switchDisabled = account.kind !== 'ready' || !account.profile || checking || participation.pending;
    const systemSettingsLink = <Pressable accessibilityRole="button" accessibilityLabel="시스템 설정에서 권한 바꾸기" onPress={openSystemSettings}
        hitSlop={verticalHitSlop} style={({ pressed }) => [settingsStyles.headerLink, pressed && settingsStyles.pressed]}>
        <Text style={settingsStyles.headerLinkLabel}>시스템 설정 ›</Text>
    </Pressable>;
    return <Screen title="설정" back={{ label: '마이로 돌아가기', onPress: () => router.dismissTo('/my') }}>
        {account.kind !== 'ready' ? <StateView kind={account.kind} onRetry={account.kind === 'error' ? retry : undefined} /> : <>
            <Group title="계정">
                <AccountSetting key={account.userId} profile={account.profile} onSaved={update} />
            </Group>
            <Group title="감상 공개">
                <VisibilitySetting key={account.userId} userId={account.userId} />
            </Group>
            <Group title="랭킹">
                <Card compact>
                    <View style={settingsStyles.row}>
                        <Text style={settingsStyles.rowLabel}>독서왕 랭킹 참여</Text>
                        <Switch accessibilityRole="switch" accessibilityLabel="독서왕 랭킹 참여" style={styles.switch}
                            accessibilityState={{ checked: account.profile?.rankingOptIn ?? false, disabled: switchDisabled }}
                            disabled={switchDisabled} value={account.profile?.rankingOptIn ?? false}
                            trackColor={{ false: colors.brand.sand, true: colors.brand.espresso }} thumbColor={colors.surface.card}
                            onValueChange={value => { void changeParticipation(value); }} />
                    </View>
                    {!account.profile && <Text style={settingsStyles.rowNote}>참여 상태를 확인해 주세요.</Text>}
                    {(account.offline || offline) && <StateView kind="offline" />}
                    {participation.isError && <RankingError error={participation.error} />}
                    {account.failed && <StateView kind="error" message="랭킹 참여 상태를 새로 확인하지 못했어요." onRetry={retry} />}
                    {!account.profile && account.offline && <SecondaryButton label="연결 후 참여 상태 확인" onPress={retry} />}
                </Card>
            </Group>
        </>}
        <Group title="권한" action={systemSettingsLink}>
            <Card compact>
                <PermissionRow name="카메라" status={permissions.camera} fallback="허용하지 않아도 직접 입력할 수 있어요." />
                <View style={settingsStyles.divider} />
                <PermissionRow name="알림" status={permissions.notifications} fallback="허용하지 않아도 앱 안 안내를 볼 수 있어요." />
            </Card>
        </Group>
        {error && <StateView kind="error" message={error} />}
        <Pressable accessibilityRole="button" accessibilityLabel={leaving ? '로그아웃 중이에요' : '로그아웃'} accessibilityState={{ disabled: leaving }}
            disabled={leaving} onPress={confirmSignOut} style={({ pressed }) => [settingsStyles.signOut, (leaving || pressed) && settingsStyles.dimmed]}>
            <Text style={settingsStyles.signOutLabel}>{leaving ? '로그아웃 중이에요' : '로그아웃'}</Text>
        </Pressable>
    </Screen>;
}

/** 카드 위 작은 묶음 제목. 보조 기술에서는 header로 읽는다. action은 제목 줄 오른쪽에 둔다. */
function Group({ title, action, children }: PropsWithChildren<{ title: string; action?: ReactNode }>) {
    return <View style={settingsStyles.group}>
        <View style={settingsStyles.groupHeader}>
            <Text accessibilityRole="header" style={settingsStyles.groupTitle}>{title}</Text>
            {action}
        </View>
        {children}
    </View>;
}

const permissionIcons: Record<PermissionStatus, keyof typeof MaterialCommunityIcons.glyphMap> = {
    loading: 'clock-outline', granted: 'check-circle-outline', denied: 'alert-circle-outline',
    undetermined: 'help-circle-outline', error: 'alert-circle-outline',
};

/**
 * 왼쪽 권한 이름, 오른쪽 작은 아이콘 + 상태 글자. 색만으로 구분하지 않도록 아이콘 모양과 글자를 함께 쓰고 한 요소로 읽는다.
 * 거절됐을 때만 그 아래에 대체 방법(NFR-07·08)을 한 줄 보여 준다.
 */
function PermissionRow({ name, status, fallback }: { name: string; status: PermissionStatus; fallback: string }) {
    const denied = status === 'denied';
    return <View>
        <View accessible accessibilityLabel={`${name} ${permissionLabels[status]}`} style={settingsStyles.row}>
            <Text style={settingsStyles.rowLabel}>{name}</Text>
            <View style={settingsStyles.permissionStatus}>
                <MaterialCommunityIcons testID={`permission-icon-${name}`} name={permissionIcons[status]} size={sizes.icon * 0.6}
                    color={denied ? colors.state.error : colors.text.muted} accessible={false} />
                <Text style={denied ? settingsStyles.permissionDenied : settingsStyles.permissionLabel}>{permissionLabels[status]}</Text>
            </View>
        </View>
        {denied && <Text style={settingsStyles.rowNote}>{fallback}</Text>}
    </View>;
}

function VisibilitySetting({ userId }: { userId: string }) {
    const [visibility, setVisibility] = useState<ReviewVisibility | null>(() => {
        try { return reviewPreferences.load(userId); } catch { return null; }
    });
    const [message, setMessage] = useState<string>();
    const [error, setError] = useState<string>();
    const save = (value: ReviewVisibility) => {
        try {
            reviewPreferences.save(userId, value);
            setVisibility(value);
            setError(undefined);
            setMessage('기본 공개 범위를 저장했어요.');
        } catch { setError('기본 공개 범위를 저장하지 못했어요. 다시 선택해 주세요.'); setMessage(undefined); }
    };
    return <Card compact>
        <View style={settingsStyles.row}>
            <Text style={settingsStyles.rowLabel}>새 감상 기본 공개</Text>
            {/* 오른쪽 작은 알약 선택 버튼. 선택은 진한 바탕·굵은 글씨로 보이고 보조 기술에는 selected로 전달한다. */}
            <View testID="visibility-pill" style={settingsStyles.pill}>
                {(['PRIVATE', 'PUBLIC'] as const).map(value => {
                    const selected = value === visibility;
                    const label = value === 'PRIVATE' ? '나만 보기' : '공개';
                    return <Pressable key={value} accessibilityRole="button" accessibilityLabel={label} accessibilityHint="새 감상 기본 공개 범위"
                        accessibilityState={{ selected }} onPress={() => save(value)} hitSlop={verticalHitSlop}
                        style={[settingsStyles.pillItem, selected && settingsStyles.pillSelected]}>
                        <Text style={selected ? settingsStyles.pillLabelSelected : settingsStyles.pillLabel}>{label}</Text>
                    </Pressable>;
                })}
            </View>
        </View>
        <Text style={settingsStyles.rowNote}>이미 쓴 감상은 바뀌지 않아요.</Text>
        {visibility === null && <StateView kind="error" message="저장된 기본 공개 범위를 확인하지 못했어요. 적용할 범위를 선택해 주세요." />}
        {message && <Text accessibilityLiveRegion="polite" style={settingsStyles.rowNote}>{message}</Text>}
        {error && <StateView kind="error" message={error} />}
    </Card>;
}
