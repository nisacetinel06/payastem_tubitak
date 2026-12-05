import { describe, expect, it } from 'vitest'
import { countWords, phonePattern } from './validators'
import { isValidTCKimlik } from './tcKimlik'
describe('T.C. kimlik numarası doğrulama',()=>{it('geçerli kontrol basamaklarını kabul eder',()=>expect(isValidTCKimlik('10000000146')).toBe(true));it('başında sıfır olanı reddeder',()=>expect(isValidTCKimlik('00000000000')).toBe(false));it('11 haneden kısa olanı reddeder',()=>expect(isValidTCKimlik('123')).toBe(false))})
describe('telefon doğrulama',()=>{it('05 ile başlayan 11 rakamı kabul eder',()=>expect(phonePattern.test('05321234567')).toBe(true));it('sabit hat biçimini reddeder',()=>expect(phonePattern.test('03261234567')).toBe(false))})
describe('kelime sayacı',()=>{it('boşlukları ayraç sayar',()=>expect(countWords('  Merhaba   dünya\nPayas ')).toBe(3));it('boş metinde sıfır verir',()=>expect(countWords('  ')).toBe(0))})
import { buildApplicationSchema } from './validators'
describe('veritabanından gelen form şeması',()=>{
 const valid={tc_kimlik_no:'10000000146',ad_soyad:'Ayşe Yılmaz',okul:'Payas Lisesi',sinif:'10',ilce:'Payas',ogrenci_telefon:'05321234567',veli_ad_soyad:'Ali Yılmaz',veli_telefon:'05321234568',lgs_puani:'400',deneyim:'yok',taahhut_katilim:true,veli_izni:true,ulasim_beyani:true,kvkk_onay:true}
 const questions=[{key:'cevap_1',label:'Soru 1',required:true},{key:'soru_x',label:'Soru 2',required:false}]
 it('izin verilen sınıfı ve zorunlu cevabı kabul eder',()=>expect(buildApplicationSchema(questions,['9','10']).safeParse({...valid,answers:{cevap_1:'cevap',soru_x:''}}).success).toBe(true))
 it('kısıtlanan sınıfı reddeder',()=>expect(buildApplicationSchema(questions,['9','10','11']).safeParse({...valid,sinif:'12',answers:{cevap_1:'cevap',soru_x:''}}).success).toBe(false))
 it('boş zorunlu soruyu reddeder',()=>expect(buildApplicationSchema(questions,['10']).safeParse({...valid,answers:{cevap_1:' ',soru_x:'x'}}).success).toBe(false))
 it('100 kelimeyi aşan cevabı reddeder',()=>expect(buildApplicationSchema(questions,['10']).safeParse({...valid,answers:{cevap_1:'a '.repeat(101),soru_x:''}}).success).toBe(false))
})
