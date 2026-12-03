import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { BottomTabBar } from 'expo-router/tabs';
import { useState, type ComponentProps } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TabBottomInsetContext } from '../../src/components';
import { tabBarFrame } from '../../src/domain/tabBarLayout';
import { TimerMiniBar } from '../../src/reading/TimerMiniBar';
import { colors, fontFamilies, sizes, spacing, typography } from '../../src/theme';

export const unstable_settings = { initialRouteName: 'index' };

type IconName = ComponentProps<typeof Ionicons>['name'];

const tabs: { name: string; title: string; icon: IconName; selectedIcon: IconName }[] = [
    { name: 'shelf', title: '책장', icon: 'library-outline', selectedIcon: 'library' },
    { name: 'calendar', title: '캘린더', icon: 'calendar-outline', selectedIcon: 'calendar' },
    { name: 'index', title: '홈', icon: 'home-outline', selectedIcon: 'home' },
    { name: 'lounge', title: '라운지', icon: 'chatbubbles-outline', selectedIcon: 'chatbubbles' },
    { name: 'my', title: '마이', icon: 'person-outline', selectedIcon: 'person' },
];

export default function TabLayout() {
    const insets = useSafeAreaInsets();
    // #138 아이콘·글자 영역 + 아래쪽 안전 영역만 두고, 안전 영역이 0인 기기는 spacing.xs만 띄운다.
    const frame = tabBarFrame(sizes.tabBar, insets.bottom, spacing.xs);
    // #177 미니 바 높이(없으면 0). 모든 탭의 공통 Screen이 이만큼 아래를 비운다.
    const [miniBarHeight, setMiniBarHeight] = useState(0);

    return (
        <TabBottomInsetContext.Provider value={miniBarHeight}>
            <Tabs
                // #150 진행 중 타이머 미니 바를 탭 바 바로 위에 둔다. #175 보일지는 선택된 탭 이름으로 정한다(탭 위에 다른 화면이 덮여도 바뀌지 않는다).
                // #177 바는 탭 화면 위에 겹쳐 띄워 탭 화면 영역 크기를 바꾸지 않고, 가리는 만큼은 Screen 아래 여백으로 비운다.
                tabBar={props => <><TimerMiniBar tabName={props.state.routes[props.state.index].name} bottom={frame.height} onHeight={setMiniBarHeight} /><BottomTabBar {...props} /></>}
                screenOptions={{
                    headerShown: false,
                    // #177 탭 화면 칸 자체도 paper로 채워 바깥 회색이 보이지 않게 한다.
                    sceneStyle: styles.scene,
                    tabBarActiveTintColor: colors.brand.camel,
                    tabBarInactiveTintColor: colors.surface.paper,
                    tabBarStyle: [styles.bar, frame],
                    tabBarItemStyle: styles.item,
                }}
            >
                {tabs.map(({ name, title, icon, selectedIcon }) => (
                    <Tabs.Screen
                        key={name}
                        name={name}
                        options={{
                            title,
                            tabBarAccessibilityLabel: title,
                            tabBarIcon: ({ focused }) => (
                                <Ionicons accessible={false} name={focused ? selectedIcon : icon} size={sizes.icon} color={focused ? colors.brand.camel : colors.surface.paper} />
                            ),
                            tabBarLabel: ({ focused }) => (
                                <Text style={[styles.label, focused && styles.selectedLabel]}>{title}</Text>
                            ),
                        }}
                    />
                ))}
            </Tabs>
        </TabBottomInsetContext.Provider>
    );
}

const styles = StyleSheet.create({
    scene: { backgroundColor: colors.surface.paper },
    bar: { backgroundColor: colors.brand.espresso, borderTopColor: colors.line.border, paddingTop: spacing.xs },
    item: { minHeight: sizes.minTouch, minWidth: sizes.minTouch },
    label: { ...typography.footnote, color: colors.surface.paper },
    selectedLabel: { fontFamily: fontFamilies.bold, color: colors.brand.camel },
});
