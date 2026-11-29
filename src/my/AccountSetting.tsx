import { useRef, useState } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, Text, TextInput, View } from 'react-native';
import { isOnline } from '../api/connectivity';
import { patchMe } from '../api/endpoints';
import { ApiError } from '../api/errors';
import type { MeResponse } from '../api/types';
import { Card, PrimaryButton, SecondaryButton, StateView } from '../components';
import { isValidNickname, nicknameLength, normalizeNickname, NICKNAME_MAX_LENGTH } from '../domain/nicknameRules';
import { colors, sizes } from '../theme';
import { settingsStyles as styles } from './settingsStyles';

const rule = '1~15자로 입력해 주세요';
const offlineNotice = '인터넷에 연결되면 바꿀 수 있어요.';

/**
 * #134 S-81 · FR-10 계정 카드: 아이디와 닉네임을 보여 주고 닉네임을 바꾼다.
 * 닉네임은 서버 계정 정보라 ADR-0003대로 연결을 먼저 확인하고, 오프라인이면 요청하지 않는다.
 * 401은 API 클라이언트가 공통 인증 처리(로그아웃·재로그인 안내)로 넘긴다.
 */
export function AccountSetting({ profile, onSaved }: { profile: MeResponse | null; onSaved: (profile: MeResponse) => void }) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState('');
    const [saving, setSaving] = useState(false);
    const savingRef = useRef(false);
    const [error, setError] = useState<string>();
    const [offline, setOffline] = useState(false);
    const length = nicknameLength(draft);
    const valid = isValidNickname(draft);

    const open = () => {
        if (!profile) return;
        setDraft(profile.nickname);
        setError(undefined);
        setOffline(false);
        setEditing(true);
    };
    const close = () => { setEditing(false); setError(undefined); setOffline(false); };
    const save = async () => {
        if (!profile || savingRef.current || !isValidNickname(draft)) return;
        const nickname = normalizeNickname(draft);
        if (nickname === profile.nickname) { close(); return; }
        savingRef.current = true;
        setSaving(true);
        setError(undefined);
        try {
            if (!await isOnline()) { setOffline(true); return; }
            setOffline(false);
            const saved = await patchMe({ nickname });
            if (saved.id !== profile.id) throw new ApiError('invalid-response', 'INVALID_RESPONSE', '계정을 확인하지 못했어요. 다시 시도해 주세요.');
            onSaved(saved);
            setEditing(false);
        } catch (cause) {
            if (cause instanceof ApiError && cause.kind === 'offline') setOffline(true);
            else if (cause instanceof ApiError && cause.status === 400) setError(cause.code === 'HTTP_400' ? rule : cause.message);
            else setError(cause instanceof ApiError ? cause.message : '닉네임을 바꾸지 못했어요. 다시 시도해 주세요.');
        } finally { savingRef.current = false; setSaving(false); }
    };

    return <Card compact>
        <View style={styles.row}>
            <Text style={styles.fieldLabel}>아이디</Text>
            <Text style={styles.fieldValue}>{profile ? profile.username ?? '확인하지 못했어요' : '계정 정보를 확인해 주세요'}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
            <Text style={styles.fieldLabel}>닉네임</Text>
            <Text style={styles.fieldValue}>{profile?.nickname ?? '계정 정보를 확인해 주세요'}</Text>
            {profile && !editing && <Pressable accessibilityRole="button" accessibilityLabel="닉네임 바꾸기" onPress={open}
                style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
                <MaterialCommunityIcons testID="nickname-edit-icon" name="pencil-outline" size={sizes.icon * 0.75} color={colors.text.muted} accessible={false} />
            </Pressable>}
        </View>
        {profile && editing && <View style={styles.editor}>
            <TextInput accessibilityLabel="새 닉네임" accessibilityHint={rule} value={draft} editable={!saving}
                onChangeText={value => { setDraft(value); setError(undefined); setOffline(false); }}
                onSubmitEditing={() => { void save(); }} returnKeyType="done" autoFocus
                placeholder="새 닉네임" placeholderTextColor={colors.text.muted}
                style={[styles.input, error ? styles.inputInvalid : null]} />
            {error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
            <View style={styles.inputMeta}>
                <Text style={valid ? styles.counter : styles.error}>{rule}</Text>
                <Text accessibilityLabel={`${length}자 입력, 최대 ${NICKNAME_MAX_LENGTH}자`} style={valid ? styles.counter : styles.error}>
                    {`${length}/${NICKNAME_MAX_LENGTH}`}
                </Text>
            </View>
            {offline && <StateView kind="offline" message={offlineNotice} />}
            <View style={styles.actions}>
                <View style={styles.action}><SecondaryButton label="취소" accessibilityLabel="닉네임 바꾸기 취소" disabled={saving} onPress={close} /></View>
                <View style={styles.action}><PrimaryButton label={saving ? '저장 중이에요' : '저장'} accessibilityLabel="닉네임 저장"
                    disabled={!valid || saving} onPress={() => { void save(); }} /></View>
            </View>
        </View>}
    </Card>;
}
