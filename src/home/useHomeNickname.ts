import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { tokenStorage } from '../api/tokenStorage';
import { cachedProfile } from '../my/useMyProfile';

/**
 * #161 S-10: 홈 인사에 쓸 닉네임. 서버에 묻지 않고 마이(S-80)가 기기에 저장해 둔 계정 정보만 읽는다.
 * 오프라인이어도 홈이 바로 뜨고, 저장된 값이 없으면 null(닉네임 없이 인사)이다.
 */
export function useHomeNickname(): string | null {
    const [nickname, setNickname] = useState<string | null>(null);
    useFocusEffect(useCallback(() => {
        let active = true;
        tokenStorage.getSession()
            .then(session => { if (active) setNickname(session ? cachedProfile(session.userId)?.nickname ?? null : null); })
            .catch(() => { /* 닉네임을 못 읽어도 인사는 닉네임 없이 보여 준다. */ });
        return () => { active = false; };
    }, []));
    return nickname;
}
