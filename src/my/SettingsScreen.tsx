import { useRef, useState, type PropsWithChildren } from 'react';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Alert, Linking, Pressable, Switch, Text, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { isOnline } from '../api/connectivity';
import { Card, Screen, SecondaryButton, StateView } from '../components';
import { colors, sizes } from '../theme';
import { AccountSetting } from './AccountSetting';
import { reviewPreferences, type ReviewVisibility } from './preferences';
import { useMyProfile } from './useMyProfile';
import { permissionLabels, usePermissions, type PermissionStatus } from './usePermissions';
import { styles } from './styles';
import { settingsStyles } from './settingsStyles';

// #134: 새 패키지 없이 이미 쓰는 expo-constants로 app.json의 version을 읽는다. 읽지 못하면 표시하지 않는다.
const appVersion = Constants.expoConfig?.version;

export function SettingsScreen() {
    const { signOut } = useAuth();
    const { state: account, retry, update } = useMyProfile();
    const permissions = usePermissions();
    const [offline, setOffline] = useState(false);
    const [error, setError] = useState<string>();
    const [checking, setChecking] = useState(false);
    const checkingRef = useRef(false);
    const [leaving, setLeaving] = useState(false);
    const leavingRef = useRef(false);
    const changeParticipation = async (optIn: boolean) => {
        if (checkingRef.current) return;
        checkingRef.current = true;
        setChecking(true);
        try {
            if (!await isOnline()) { setOffline(true); return; }
            setOffline(false);
            router.push(optIn ? '/ranking/consent' : '/ranking/withdraw');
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
    const needsSystemSettings = ([permissions.camera, permissions.notifications] as PermissionStatus[])
        .some(status => status !== 'granted' && status !== 'loading');
    return <Screen title="설정" back={{ label: '마이로 돌아가기', onPress: () => router.dismissTo('/my') }}>
        {account.kind !== 'ready' ? <StateView kind={account.kind} onRetry={account.kind === 'error' ? retry : undefined} /> : <>
            <Group title="계정">
                <AccountSetting key={account.userId} profile={account.profile} onSaved={update} />
            </Group>
            <Group title="감상 공개">
                <VisibilitySetting key={account.userId} userId={account.userId} />
            </Group>
            <Group title="랭킹">
                <Card>
                    <View style={settingsStyles.switchRow}>
                        <Text style={settingsStyles.switchLabel}>독서왕 랭킹 참여</Text>
                        <Switch accessibilityRole="switch" accessibilityLabel="독서왕 랭킹 참여" style={styles.switch}
                            accessibilityState={{ checked: account.profile?.rankingOptIn ?? false, disabled: !account.profile || checking }}
                            disabled={!account.profile || checking} value={account.profile?.rankingOptIn ?? false}
                            trackColor={{ false: colors.brand.sand, true: colors.brand.espresso }} thumbColor={colors.surface.card}
                            onValueChange={value => { void changeParticipation(value); }} />
                    </View>
                    {/* 서버는 타이머로 잰 시간만 집계한다(직접 입력한 기록 제외). */}
                    <Text style={styles.meta}>{account.profile ? '켜면 이번 주 타이머 독서 시간이 닉네임과 함께 랭킹에 보여요.' : '참여 상태를 확인해 주세요.'}</Text>
                    {(account.offline || offline) && <StateView kind="offline" />}
                    {account.failed && <StateView kind="error" message="랭킹 참여 상태를 새로 확인하지 못했어요." onRetry={retry} />}
                    {!account.profile && account.offline && <SecondaryButton label="연결 후 참여 상태 확인" onPress={retry} />}
                </Card>
            </Group>
        </>}
        <Group title="권한">
            <Card>
                <PermissionRow name="카메라" status={permissions.camera} usage="바코드 스캔에 사용해요."
                    fallback="허용하지 않아도 직접 입력할 수 있어요." />
                <PermissionRow name="알림" status={permissions.notifications} usage="타이머 진행 알림에 사용해요."
                    fallback="허용하지 않아도 앱 안 안내를 볼 수 있어요." />
                {/* 허용되지 않은 권한이 있으면 큰 버튼, 그렇지 않으면 맨 아래 작은 링크로 같은 시스템 설정을 연다. */}
                {needsSystemSettings
                    ? <SecondaryButton label="시스템 설정 열기" onPress={openSystemSettings} />
                    : <Pressable accessibilityRole="button" accessibilityLabel="시스템 설정에서 권한 바꾸기" onPress={openSystemSettings}
                        style={({ pressed }) => [settingsStyles.settingsLink, pressed && settingsStyles.pressed]}>
                        <Text style={settingsStyles.settingsLinkLabel}>시스템 설정에서 바꾸기 ›</Text>
                    </Pressable>}
            </Card>
        </Group>
        {error && <StateView kind="error" message={error} />}
        <Pressable accessibilityRole="button" accessibilityLabel={leaving ? '로그아웃 중이에요' : '로그아웃'} accessibilityState={{ disabled: leaving }}
            disabled={leaving} onPress={confirmSignOut} style={({ pressed }) => [settingsStyles.signOut, (leaving || pressed) && settingsStyles.dimmed]}>
            <Text style={settingsStyles.signOutLabel}>{leaving ? '로그아웃 중이에요' : '로그아웃'}</Text>
        </Pressable>
        {appVersion && <Text style={settingsStyles.version}>{`앱 버전 ${appVersion}`}</Text>}
    </Screen>;
}

/** 카드 위 작은 묶음 제목. 보조 기술에서는 header로 읽는다. */
function Group({ title, children }: PropsWithChildren<{ title: string }>) {
    return <View style={settingsStyles.group}>
        <Text accessibilityRole="header" style={settingsStyles.groupTitle}>{title}</Text>
        {children}
    </View>;
}

const permissionIcons: Record<PermissionStatus, keyof typeof Ionicons.glyphMap> = {
    loading: 'time-outline', granted: 'checkmark-circle', denied: 'close-circle-outline',
    undetermined: 'help-circle-outline', error: 'alert-circle-outline',
};

/**
 * "카메라 ✓ 허용됨"처럼 아이콘 모양과 글자로 상태를 함께 보여 주고 한 요소로 읽는다.
 * 거절됐을 때만 용도 아래에 대체 방법(NFR-07·08)을 한 줄 더 보여 준다.
 */
function PermissionRow({ name, status, usage, fallback }: { name: string; status: PermissionStatus; usage: string; fallback: string }) {
    const granted = status === 'granted';
    return <View style={settingsStyles.permission}>
        <View accessible accessibilityLabel={`${name} ${permissionLabels[status]}`} style={settingsStyles.permissionLine}>
            <Text style={settingsStyles.permissionName}>{name}</Text>
            <Ionicons name={permissionIcons[status]} size={sizes.icon} color={granted ? colors.brand.espresso : colors.text.muted} accessible={false} />
            <Text style={granted ? settingsStyles.permissionStatus : settingsStyles.permissionStatusMuted}>{permissionLabels[status]}</Text>
        </View>
        <Text style={styles.meta}>{usage}</Text>
        {status === 'denied' && <Text style={styles.meta}>{fallback}</Text>}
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
    return <Card>
        <Text style={styles.body}>새 감상 기본 공개 범위</Text>
        {/* 좌우로 붙은 같은 폭 두 칸. 선택은 진한 바탕·굵은 글씨로 보이고 보조 기술에는 selected로 전달한다. */}
        <View style={settingsStyles.segment}>
            {(['PRIVATE', 'PUBLIC'] as const).map((value, index) => {
                const selected = value === visibility;
                const label = value === 'PRIVATE' ? '나만 보기' : '공개';
                return <Pressable key={value} accessibilityRole="button" accessibilityLabel={label} accessibilityHint="새 감상 기본 공개 범위"
                    accessibilityState={{ selected }} onPress={() => save(value)}
                    style={[settingsStyles.segmentItem, index > 0 && settingsStyles.segmentDivider, selected && settingsStyles.segmentSelected]}>
                    <Text style={selected ? settingsStyles.segmentLabelSelected : settingsStyles.segmentLabel}>{label}</Text>
                </Pressable>;
            })}
        </View>
        <Text style={styles.meta}>이미 쓴 감상의 공개 범위는 바뀌지 않아요.</Text>
        {visibility === null && <StateView kind="error" message="저장된 기본 공개 범위를 확인하지 못했어요. 적용할 범위를 선택해 주세요." />}
        {message && <Text accessibilityLiveRegion="polite" style={styles.meta}>{message}</Text>}
        {error && <StateView kind="error" message={error} />}
    </Card>;
}
