import { describe, expect, it } from 'vitest'
import { countWords, phonePattern } from './validators'
import { isValidTCKimlik } from './tcKimlik'
describe('T.C. kimlik numarası doğrulama',()=>{it('geçerli kontrol basamaklarını kabul eder',()=>expect(isValidTCKimlik('10000000146')).toBe(true));it('başında sıfır olanı reddeder',()=>expect(isValidTCKimlik('00000000000')).toBe(false));it('11 haneden kısa olanı reddeder',()=>expect(isValidTCKimlik('123')).toBe(false))})
describe('telefon doğrulama',()=>{it('05 ile başlayan 11 rakamı kabul eder',()=>expect(phonePattern.test('05321234567')).toBe(true));it('sabit hat biçimini reddeder',()=>expect(phonePattern.test('03261234567')).toBe(false))})
describe('kelime sayacı',()=>{it('boşlukları ayraç sayar',()=>expect(countWords('  Merhaba   dünya\nPayas ')).toBe(3));it('boş metinde sıfır verir',()=>expect(countWords('  ')).toBe(0))})
