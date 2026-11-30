import type { TextStyle } from 'react-native';

// Figma v1.0 `독파민 / 색상 v1.0 (브라운 밝은안)` 변수
export const colors = {
    brand: {
        espresso: '#3B2A28', // 주 글자·주 버튼·탭 바
        camel: '#C8A86B', // 강조·주 버튼 글자·선택 탭
        sand: '#E6D8BF', // 책등·보조·진행 막대 빈 부분
    },
    surface: {
        paper: '#FDFBF7', // 화면 배경·어두운 배경 위 글자
        card: '#FFFFFF', // 카드 배경
        sandSoft: '#F4EDE1', // 통계 칸 배경
        chip: '#F6F0E6', // 칩·보조 버튼 배경
    },
    line: {
        border: '#ECE3D4', // 테두리·구분선
    },
    text: {
        muted: '#6A4D39', // 보조 글자·상태 라벨·진행 막대 채움
    },
    state: {
        error: '#9D3529', // 오류 글자
        errorBg: '#F8E2DD', // 오류 배경
    },
    // #156 S-70·S-71: 라운지 감상 카드 머리 아랫줄(상대 시간) 전용 보조 토큰(11개 역할 토큰 밖). muted보다 연하고 흰 카드 위 대비 4.5:1 이상이다.
    subtle: {
        text: '#8A7260', // 카드 시간 글자
    },
    // #150 S-10: 홈 진행 중 타이머 카드의 "읽는 중" 칩 전용 보조 토큰(11개 역할 토큰 밖).
    reading: {
        text: '#276B43', // 읽는 중 점·글자
        bg: '#E4F2E8', // 읽는 중 칩 배경
    },
    // #152 S-62: 월간 통계 장르별 점·막대 채움 전용 보조 토큰(11개 역할 토큰 밖). 많이 읽은 순서대로 쓰고 5개를 넘으면 반복한다.
    genre: {
        first: '#5B4038', // 1등: espresso 계열
        second: '#C8A86B', // camel
        third: '#9FB3A4', // 연한 초록 회색
        fourth: '#C9A196', // 연한 분홍 갈색
        fifth: '#A9B4C2', // 연한 푸른 회색
    },
    // S-73 · AOS#126: 독서왕 랭킹 1~3위 줄 전용 보조 토큰(11개 역할 토큰 밖). 줄 배경과 조금 진한 순위 칸 색이다.
    rank: {
        gold: '#FBEFC4', // 1위 줄 배경
        goldStrong: '#F3DC8E', // 1위 순위 칸
        sky: '#DDEDF7', // 2위 줄 배경
        skyStrong: '#BFDCEE', // 2위 순위 칸
        orange: '#FBE1CB', // 3위 줄 배경
        orangeStrong: '#F4C49B', // 3위 순위 칸
    },
} as const;

export const fontFamilies = {
    regular: 'NotoSansKR_400Regular',
    medium: 'NotoSansKR_500Medium',
    bold: 'NotoSansKR_700Bold',
} as const;

const textStyle = (
    fontSize: number,
    weight: keyof typeof fontFamilies,
    lineHeight = fontSize * 1.25,
): TextStyle => ({ fontFamily: fontFamilies[weight], fontSize, lineHeight });

export const typography = {
    // #142 S-41 독서 측정 중 큰 타이머 숫자 전용이다.
    display: textStyle(40, 'bold', 50),
    // S-80 마이 "나의 독서" 총 독서시간 큰 숫자 전용이다.
    stat: textStyle(34, 'medium', 42),
    heading: textStyle(21, 'bold'),
    titleLarge: textStyle(20, 'regular'),
    title: textStyle(18, 'medium'),
    titleSmall: textStyle(16, 'medium', 21),
    body: textStyle(16, 'regular', 22),
    label: textStyle(14, 'medium'),
    bodySmall: textStyle(13, 'regular'),
    caption: textStyle(12, 'medium'),
    tab: textStyle(11, 'medium'),
    footnote: textStyle(11, 'regular'),
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radii = { small: 4, button: 14, card: 18, pill: 24 } as const;
export const sizes = { minTouch: 44, button: 52, icon: 24, tabBar: 52, progress: 32 } as const;
