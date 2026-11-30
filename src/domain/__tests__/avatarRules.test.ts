import { avatarInitial } from '../avatarRules';

test.each([
    ['독자', '독'],
    ['  산책하는 사람 ', '산'],
    ['reader', 'R'],
    ['📚책벌레', '📚'],
    ['', '?'],
    ['   ', '?'],
    [null, '?'],
])('#156 S-70 S-71 닉네임 "%s"의 아바타 글자는 "%s"예요', (nickname, initial) => {
    expect(avatarInitial(nickname)).toBe(initial);
});
