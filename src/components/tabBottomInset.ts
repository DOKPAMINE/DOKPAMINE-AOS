import { createContext, useContext } from 'react';

/**
 * #177 하단 탭 위에 겹쳐 띄운 진행 중 타이머 미니 바(#150)의 높이. 미니 바가 없으면 0이다.
 * 탭 레이아웃이 한 곳에서 넣어 주고 공통 Screen이 이만큼 아래를 비운다. 탭 밖 화면은 늘 0이다.
 */
export const TabBottomInsetContext = createContext(0);

export function useTabBottomInset() {
    return useContext(TabBottomInsetContext);
}
