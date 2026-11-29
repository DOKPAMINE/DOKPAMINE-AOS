/**
 * 하단 탭 바 크기 계산(#138). 탭 바는 아이콘·글자 영역(contentHeight)과 아래쪽 안전 영역만 차지한다.
 * 아래쪽 안전 영역(bottomInset)이 없는 기기는 minBottom만큼만 띄운다. 값은 기기마다 고정하지 않고
 * react-native-safe-area-context의 insets.bottom을 받는다.
 */
export function tabBarFrame(contentHeight: number, bottomInset: number, minBottom: number) {
    const paddingBottom = Math.max(bottomInset, minBottom);
    return { height: contentHeight + paddingBottom, paddingBottom };
}
