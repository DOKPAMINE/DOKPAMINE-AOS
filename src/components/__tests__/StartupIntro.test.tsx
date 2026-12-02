import { act, render, screen } from '@testing-library/react-native';

import { STARTUP_INTRO_FADE_MS, STARTUP_INTRO_MIN_MS, StartupIntro } from '../StartupIntro';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const intro = () => screen.queryByLabelText('독파민 불러오는 중');

test('시작 로고 화면은 최소 시간 동안 보이고 페이드아웃 뒤 사라져요', async () => {
    await render(<StartupIntro ready />);
    expect(intro()).toBeOnTheScreen();
    expect(screen.getByRole('progressbar', { name: '독파민 불러오는 중' })).toBeOnTheScreen();

    await act(async () => { jest.advanceTimersByTime(STARTUP_INTRO_MIN_MS - 100); });
    expect(intro()).toBeOnTheScreen();

    await act(async () => { jest.advanceTimersByTime(100); });
    await act(async () => { jest.advanceTimersByTime(STARTUP_INTRO_FADE_MS + 50); });
    expect(intro()).toBeNull();
});

test('초기화가 최소 시간보다 오래 걸리면 끝날 때까지 시작 로고 화면을 유지해요', async () => {
    const result = await render(<StartupIntro ready={false} />);

    await act(async () => { jest.advanceTimersByTime(STARTUP_INTRO_MIN_MS * 5); });
    expect(intro()).toBeOnTheScreen();

    await result.rerender(<StartupIntro ready />);
    await act(async () => { jest.advanceTimersByTime(STARTUP_INTRO_FADE_MS + 50); });
    expect(intro()).toBeNull();
});

test('한 번 사라진 시작 로고 화면은 초기화 상태가 다시 바뀌어도 나타나지 않아요', async () => {
    const result = await render(<StartupIntro ready />);
    await act(async () => { jest.advanceTimersByTime(STARTUP_INTRO_MIN_MS); });
    await act(async () => { jest.advanceTimersByTime(STARTUP_INTRO_FADE_MS + 50); });
    expect(intro()).toBeNull();

    await result.rerender(<StartupIntro ready={false} />);
    expect(intro()).toBeNull();
});
