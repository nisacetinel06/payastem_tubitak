import { z } from 'zod'
import { isValidTCKimlik } from './tcKimlik'
export const districts = ['Altınözü','Antakya','Arsuz','Belen','Defne','Dörtyol','Erzin','Hassa','İskenderun','Kırıkhan','Kumlu','Payas','Reyhanlı','Samandağ','Yayladağı'] as const
export const allGrades = ['9','10','11','12'] as const
export const phonePattern = /^05\d{9}$/
export const countWords = (text: string) => text.trim() ? text.trim().split(/\s+/u).length : 0
export type FormQuestion = { key: string; label: string; required: boolean }
const requiredAnswer = z.string().trim().min(1, 'Bu soruyu yanıtlayın.').refine(v => countWords(v) <= 100, 'Yanıt en fazla 100 kelime olabilir.')
const optionalAnswer = z.string().refine(v => countWords(v) <= 100, 'Yanıt en fazla 100 kelime olabilir.')
const baseFields = {
  tc_kimlik_no: z.string().regex(/^\d{11}$/, 'T.C. kimlik numarası 11 rakam olmalıdır.').refine(isValidTCKimlik, 'Geçerli bir T.C. kimlik numarası girin.'),
  ad_soyad: z.string().trim().min(3, 'Adınızı ve soyadınızı yazın.').max(100), okul: z.string().trim().min(2, 'Okul adını yazın.').max(160),
  ilce: z.enum(districts, { errorMap: () => ({ message: 'İlçenizi seçin.' }) }),
  ogrenci_telefon: z.string().regex(phonePattern, 'Telefon numarası 05 ile başlamalı ve 11 rakam olmalıdır.'), veli_ad_soyad: z.string().trim().min(3, 'Veli adı ve soyadını yazın.').max(100), veli_telefon: z.string().regex(phonePattern, 'Telefon numarası 05 ile başlamalı ve 11 rakam olmalıdır.'),
  lgs_puani: z.string().trim().min(1, 'LGS puanınızı girin.').refine(v => Number.isFinite(Number(v.replace(',', '.'))) && Number(v.replace(',', '.')) >= 0 && Number(v.replace(',', '.')) <= 500, 'Puan 0 ile 500 arasında olmalıdır.'),
  deneyim: z.enum(['yok','baslangic','orta'], { errorMap: () => ({ message: 'Bir seçenek belirleyin.' }) }),
  taahhut_katilim: z.literal(true, { errorMap: () => ({ message: 'Katılım taahhüdünü onaylayın.' }) }), veli_izni: z.literal(true, { errorMap: () => ({ message: 'Veli iznini onaylayın.' }) }), ulasim_beyani: z.literal(true, { errorMap: () => ({ message: 'Ulaşım beyanını onaylayın.' }) }), kvkk_onay: z.literal(true, { errorMap: () => ({ message: 'KVKK aydınlatma metnini okuyup onaylayın.' }) }),
}
/** Sorular ve başvurabilecek sınıflar veritabanından gelir; şema bunlara göre kurulur. */
export function buildApplicationSchema(questions: FormQuestion[], grades: readonly string[]) {
  return z.object({
    ...baseFields,
    sinif: z.string().refine(v => grades.includes(v), 'Sınıfınızı seçin.'),
    answers: z.object(Object.fromEntries(questions.map(q => [q.key, q.required ? requiredAnswer : optionalAnswer]))),
  })
}
export type ApplicationValues = Omit<z.infer<ReturnType<typeof buildApplicationSchema>>, 'answers'> & { answers: Record<string, string> }
