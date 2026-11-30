import { colors, navigationTheme } from '..';

// WCAG 상대 휘도: sRGB를 선형화한 뒤 채널 가중치를 적용합니다.
function luminance(hex: string): number {
    const channels = [1, 3, 5].map((offset) => {
        const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrast(foreground: string, background: string): number {
    const values = [luminance(foreground), luminance(background)];
    return (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
}

test('WCAG 2.x · 대비 계산은 알려진 기준값과 같아요', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrast('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
    expect(contrast('#767676', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#777777', '#FFFFFF')).toBeLessThan(4.5);
});

test('Figma v1.0 · 색상 토큰은 브라운 밝은안의 11개 역할과 값만 포함해요', () => {
    const { rank: _rank, reading: _reading, genre: _genre, subtle: _subtle, ...roles } = colors;
    expect(roles).toEqual({
        brand: { espresso: '#3B2A28', camel: '#C8A86B', sand: '#E6D8BF' },
        surface: { paper: '#FDFBF7', card: '#FFFFFF', sandSoft: '#F4EDE1', chip: '#F6F0E6' },
        line: { border: '#ECE3D4' },
        text: { muted: '#6A4D39' },
        state: { error: '#9D3529', errorBg: '#F8E2DD' },
    });
    expect(Object.values(roles).flatMap(Object.values)).toHaveLength(11);
});

test('S-73 · #159 랭킹 시상대 보조 토큰은 금·은·동과 2·3위 받침 5개만 포함하고 서로 달라요', () => {
    expect(colors.rank).toEqual({ gold: '#D4A62A', silver: '#A7ADB4', bronze: '#C58B57', standSilver: '#EBDFCA', standBronze: '#F0E6D5' });
    expect(new Set(Object.values(colors.rank)).size).toBe(5);
});

test.each([['sand', colors.brand.sand], ['standSilver', colors.rank.standSilver], ['standBronze', colors.rank.standBronze]])(
    'S-73 · #159 받침 %s 위 닉네임·시간 글자의 명도 대비는 4.5:1 이상이에요', (_name, background) => {
        expect(contrast(colors.brand.espresso, background)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(colors.text.muted, background)).toBeGreaterThanOrEqual(4.5);
    });

test('S-73 · #159 받침은 1위가 가장 진하고 시상대 카드(sandSoft)와 구분돼요', () => {
    const stands = [colors.brand.sand, colors.rank.standSilver, colors.rank.standBronze].map(luminance);
    expect(stands[0]).toBeLessThan(stands[1]);
    expect(stands[1]).toBeLessThan(stands[2]);
    expect(stands[2]).toBeLessThan(luminance(colors.surface.sandSoft));
});

test.each([['gold', colors.rank.gold], ['silver', colors.rank.silver], ['bronze', colors.rank.bronze]])('S-73 · #159 순위 배지 %s 위 espresso 숫자의 명도 대비는 4.5:1 이상이에요', (_name, background) => {
    expect(contrast(colors.brand.espresso, background)).toBeGreaterThanOrEqual(4.5);
});

test('#150 S-10 · 홈 타이머 카드 읽는 중 칩 보조 토큰은 글자와 배경 2개만 포함하고 대비가 4.5:1 이상이에요', () => {
    expect(colors.reading).toEqual({ text: '#276B43', bg: '#E4F2E8' });
    expect(contrast(colors.reading.text, colors.reading.bg)).toBeGreaterThanOrEqual(4.5);
});

test('#156 S-70 S-71 · 라운지 카드 시간 보조 토큰은 글자 1개만 포함하고, muted보다 연하며 흰 카드 위 대비가 4.5:1 이상이에요', () => {
    expect(colors.subtle).toEqual({ text: '#8A7260' });
    expect(contrast(colors.subtle.text, colors.surface.card)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colors.subtle.text, colors.surface.card)).toBeLessThan(contrast(colors.text.muted, colors.surface.card));
});

test('#152 S-62 · 월간 통계 장르 색 보조 토큰은 앱 톤의 5색만 포함하고 서로 달라요', () => {
    expect(colors.genre).toEqual({ first: '#5B4038', second: '#C8A86B', third: '#9FB3A4', fourth: '#C9A196', fifth: '#A9B4C2' });
    expect(new Set(Object.values(colors.genre)).size).toBe(5);
});

test.each([
    ['본문/화면', colors.brand.espresso, colors.surface.paper],
    ['본문/카드', colors.brand.espresso, colors.surface.card],
    ['주 버튼·선택 탭', colors.brand.camel, colors.brand.espresso],
    ['비선택 탭', colors.surface.paper, colors.brand.espresso],
    ['보조 버튼', colors.brand.espresso, colors.surface.chip],
    ['보조 글자/화면', colors.text.muted, colors.surface.paper],
    ['보조 글자/카드', colors.text.muted, colors.surface.card],
    ['오류/화면', colors.state.error, colors.surface.paper],
    ['오류/오류 배경', colors.state.error, colors.state.errorBg],
    ['진행 막대 빈 부분', colors.brand.espresso, colors.brand.sand],
    ['진행 막대 채운 부분', colors.surface.paper, colors.text.muted],
])('Figma v1.0 · %s의 명도 대비는 4.5:1 이상이에요', (_usage, foreground, background) => {
    expect(contrast(foreground, background)).toBeGreaterThanOrEqual(4.5);
});

test('Figma v1.0 · 내비게이션 색상도 역할 토큰을 사용해요', () => {
    expect(navigationTheme.colors).toEqual({
        primary: colors.brand.espresso,
        background: colors.surface.paper,
        card: colors.surface.card,
        text: colors.brand.espresso,
        border: colors.line.border,
        notification: colors.state.error,
    });
});
