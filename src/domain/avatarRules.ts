/**
 * #156 S-70·S-71 아바타에 보여 줄 닉네임 첫 글자. 앞뒤 공백을 빼고 첫 글자 하나를 쓴다.
 * 이모지처럼 두 코드 단위인 글자도 반으로 자르지 않고, 영문은 대문자로 보여 준다. 닉네임이 비어 있으면 "?"다.
 * (#157 프로필 사진 기능이 생기면 사진이 없거나 못 불러올 때 이 글자를 쓴다.)
 */
export function avatarInitial(nickname: string | null | undefined): string {
    const [first] = Array.from((nickname ?? '').trim());
    return first ? first.toLocaleUpperCase('en-US') : '?';
}
