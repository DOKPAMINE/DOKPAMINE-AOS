/**
 * FR-10 · S-81 닉네임 규칙. BE `TextValues.trim`·`UpdateMeRequest`와 같게 앞뒤 공백을 지우고 1~15자를 검사한다.
 * 서버는 Java `Character.isWhitespace || Character.isSpaceChar`를 공백으로 본다. 이는 Unicode 공백 구분자(Zs)·
 * 줄 구분자(Zl)·문단 구분자(Zp)와 제어 공백(\t \n \v \f \r, U+001C~U+001F)이다. JS `trim`과 달리 U+FEFF는 남긴다.
 * 길이는 서버 `@Size`와 같은 UTF-16 코드 단위 수다(이모지 하나는 2자로 센다).
 */
export const NICKNAME_MAX_LENGTH = 15;

const edgeWhitespace = /^[\p{Zs}\p{Zl}\p{Zp}\t\n\v\f\r\u001C-\u001F]+|[\p{Zs}\p{Zl}\p{Zp}\t\n\v\f\r\u001C-\u001F]+$/gu;

export function normalizeNickname(value: string): string {
    return value.replace(edgeWhitespace, '');
}

export function nicknameLength(value: string): number {
    return normalizeNickname(value).length;
}

export function isValidNickname(value: string): boolean {
    const length = nicknameLength(value);
    return length >= 1 && length <= NICKNAME_MAX_LENGTH;
}
