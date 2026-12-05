import { z } from 'zod'
import { isValidTCKimlik } from './tcKimlik'
export const districts = ['Altınözü','Antakya','Arsuz','Belen','Defne','Dörtyol','Erzin','Hassa','İskenderun','Kırıkhan','Kumlu','Payas','Reyhanlı','Samandağ','Yayladağı'] as const
export const phonePattern = /^05\d{9}$/
export const countWords = (text: string) => text.trim() ? text.trim().split(/\s+/u).length : 0
const requiredAnswer = z.string().trim().min(1, 'Bu soruyu yanıtlayın.').refine(v => countWords(v) <= 100, 'Yanıt en fazla 100 kelime olabilir.')
const optionalAnswer = z.string().refine(v => countWords(v) <= 100, 'Yanıt en fazla 100 kelime olabilir.')
export const applicationSchema = z.object({
  tc_kimlik_no: z.string().regex(/^\d{11}$/, 'T.C. kimlik numarası 11 rakam olmalıdır.').refine(isValidTCKimlik, 'Geçerli bir T.C. kimlik numarası girin.'),
  ad_soyad: z.string().trim().min(3, 'Adınızı ve soyadınızı yazın.').max(100), okul: z.string().trim().min(2, 'Okul adını yazın.').max(160),
  sinif: z.enum(['9','10','11','12'], { errorMap: () => ({ message: 'Sınıfınızı seçin.' }) }), ilce: z.enum(districts, { errorMap: () => ({ message: 'İlçenizi seçin.' }) }),
  ogrenci_telefon: z.string().regex(phonePattern, 'Telefon numarası 05 ile başlamalı ve 11 rakam olmalıdır.'), veli_ad_soyad: z.string().trim().min(3, 'Veli adı ve soyadını yazın.').max(100), veli_telefon: z.string().regex(phonePattern, 'Telefon numarası 05 ile başlamalı ve 11 rakam olmalıdır.'),
  lgs_puani: z.string().trim().min(1, 'LGS puanınızı girin.').refine(v => Number.isFinite(Number(v.replace(',', '.'))) && Number(v.replace(',', '.')) >= 0 && Number(v.replace(',', '.')) <= 500, 'Puan 0 ile 500 arasında olmalıdır.'),
  cevap_1: requiredAnswer, cevap_2: requiredAnswer, cevap_3: requiredAnswer, cevap_4: optionalAnswer,
  deneyim: z.enum(['yok','baslangic','orta'], { errorMap: () => ({ message: 'Bir seçenek belirleyin.' }) }),
  taahhut_katilim: z.literal(true, { errorMap: () => ({ message: 'Katılım taahhüdünü onaylayın.' }) }), veli_izni: z.literal(true, { errorMap: () => ({ message: 'Veli iznini onaylayın.' }) }), ulasim_beyani: z.literal(true, { errorMap: () => ({ message: 'Ulaşım beyanını onaylayın.' }) }), kvkk_onay: z.literal(true, { errorMap: () => ({ message: 'KVKK aydınlatma metnini okuyup onaylayın.' }) }),
})
export type ApplicationValues = z.infer<typeof applicationSchema>
