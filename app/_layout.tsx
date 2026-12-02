import { Stack, usePathname } from 'expo-router';
import { ThemeProvider } from '@react-navigation/native';
import { QueryClientProvider } from '@tanstack/react-query';
import { NotoSansKR_400Regular } from '@expo-google-fonts/noto-sans-kr/400Regular';
import { NotoSansKR_500Medium } from '@expo-google-fonts/noto-sans-kr/500Medium';
import { NotoSansKR_700Bold } from '@expo-google-fonts/noto-sans-kr/700Bold';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AuthProvider, useAuth } from '../src/auth/AuthProvider';
import { connectAuthSyncLifecycle } from '../src/auth/syncLifecycle';
import { syncAfterLogin, stopRecordSync } from '../src/sync';
import { Screen, SecondaryButton, StateView } from '../src/components';
import { StartupIntro } from '../src/components/StartupIntro';
import { MixedVisibilityPrompt } from '../src/reviews/MixedVisibilityPrompt';

import { navigationTheme } from '../src/theme';
import { connectQueryManagers, queryClient } from '../src/api/queryClient';
import { connectLoungeSyncRefresh } from '../src/lounge/queries';
import { initializeDatabase, prepareRecordAccount } from '../src/db/client';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
    const [loaded, error] = useFonts({ NotoSansKR_400Regular, NotoSansKR_500Medium, NotoSansKR_700Bold });
    const [databaseReady, setDatabaseReady] = useState(false);
    const [databaseError, setDatabaseError] = useState<unknown>(null);

    useEffect(() => {
        let mounted = true;
        void initializeDatabase().then(() => { if (mounted) setDatabaseReady(true); })
            .catch(cause => { if (mounted) setDatabaseError(cause); });
        return () => { mounted = false; };
    }, []);

    // 폰트를 불러오지 못해도 시스템 글꼴로 앱을 열어 스플래시에 갇히지 않게 합니다.
    const ready = (loaded || error != null) && databaseReady;

    useEffect(() => connectQueryManagers(), []);
    // #91: 내 감상을 서버에 보낸 동기화가 끝나면 라운지 목록·검색·상세를 다시 받는다.
    useEffect(() => connectLoungeSyncRefresh(queryClient), []);
    useEffect(() => {
        let generation = 0;
        const disconnect = connectAuthSyncLifecycle({
            prepareAccount: prepareRecordAccount,
            syncAfterLogin: async (userId, token) => {
                const started = generation;
                const { repository } = await initializeDatabase(userId);
                if (started === generation) await syncAfterLogin(repository, token);
            },
            stopRecordSync: () => { generation++; stopRecordSync(); },
        });
        return () => { generation++; stopRecordSync(); disconnect(); };
    }, []);

    useEffect(() => {
        if (ready) void SplashScreen.hideAsync();
    }, [ready]);

    if (databaseError) throw databaseError;
    if (!ready) return null;

    return (
        <QueryClientProvider client={queryClient}>
            <ThemeProvider value={navigationTheme}>
                <StatusBar style="dark" />
                <AuthProvider>
                    <View style={styles.root}>
                        <AuthNavigator />
                        <StartupIntroGate />
                    </View>
                </AuthProvider>
            </ThemeProvider>
        </QueryClientProvider>
    );
}

// 시작 로고 화면: 로그인 확인이 끝날 때까지 덮어 두고, 아래의 기존 시작 흐름은 그대로 진행합니다.
function StartupIntroGate() {
    const { status } = useAuth();
    return <StartupIntro ready={status !== 'loading'} />;
}

// S-01~03 · FR-10: 세션 확인이 끝나기 전과 미인증 상태에는 탭을 마운트하지 않는다.
function AuthNavigator() {
    const { status, notice, retry, recoverSession } = useAuth();
    const pathname = usePathname();
    if (status === 'loading' || status === 'error') {
        return (
            <Screen title="독파민">
                <StateView kind={status === 'loading' ? 'loading' : 'error'} message={notice} onRetry={status === 'error' ? retry : undefined} />
                {status === 'error' && <SecondaryButton label="다시 로그인하기" onPress={() => { void recoverSession(); }} />}
            </Screen>
        );
    }
    return (<>
        <Stack screenOptions={{ headerShown: false }}>
            <Stack.Protected guard={status !== 'signedIn'}>
                <Stack.Screen name="(auth)" />
            </Stack.Protected>
            <Stack.Protected guard={status === 'signedIn'}>
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="book-add" />
                <Stack.Screen name="book" />
                <Stack.Screen name="reading-start" />
                <Stack.Screen name="lounge" />
                <Stack.Screen name="ranking" />
                <Stack.Screen name="settings" />
                <Stack.Screen name="liked-reviews" />
            </Stack.Protected>
        </Stack>
        {/* FR-08 / S-31: 공개 범위가 섞인 책을 어느 화면에서든 고르게 한다. 로그인 전 화면에는 띄우지 않고,
            S-46 90분 확인창 Modal과 겹치지 않도록 독서 타이머 화면에 있는 동안에는 미룬다. */}
        {status === 'signedIn' && <MixedVisibilityPrompt paused={pathname === '/reading-start'} />}
    </>);
}

const styles = StyleSheet.create({ root: { flex: 1 } });
