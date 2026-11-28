import { isValidNickname, nicknameLength, normalizeNickname, NICKNAME_MAX_LENGTH } from '../nicknameRules';

test('FR-10 S-81 닉네임 앞뒤 공백은 Unicode 공백까지 지우고 가운데 공백은 남겨요', () => {
    expect(normalizeNickname('  책벌레  ')).toBe('책벌레');
    expect(normalizeNickname('　 책 벌레 \t\n')).toBe('책 벌레');
    expect(normalizeNickname(' 책벌레 ')).toBe('책벌레');
});

test('FR-10 S-81 서버처럼 U+FEFF는 공백으로 보지 않아요', () => {
    expect(normalizeNickname('﻿책벌레')).toBe('﻿책벌레');
});

test.each(['', ' ', '　 \t'])('FR-10 S-81 공백만 있는 닉네임 %j는 0자라 저장할 수 없어요', value => {
    expect(nicknameLength(value)).toBe(0);
    expect(isValidNickname(value)).toBe(false);
});

test('FR-10 S-81 닉네임은 정규화 후 1자부터 15자까지 저장할 수 있어요', () => {
    expect(NICKNAME_MAX_LENGTH).toBe(15);
    expect(isValidNickname('가')).toBe(true);
    expect(isValidNickname('가'.repeat(15))).toBe(true);
    expect(isValidNickname(`  ${'가'.repeat(15)}  `)).toBe(true);
    expect(isValidNickname('가'.repeat(16))).toBe(false);
});

test('FR-10 S-81 닉네임 길이는 서버와 같은 UTF-16 단위로 세요', () => {
    expect(nicknameLength('📚')).toBe(2);
    expect(isValidNickname(`${'가'.repeat(13)}📚`)).toBe(true);
    expect(isValidNickname(`${'가'.repeat(14)}📚`)).toBe(false);
});
