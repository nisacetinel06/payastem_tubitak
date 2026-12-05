import { supabase } from './supabase'
import { allGrades, type FormQuestion } from './validators'
export type FormConfig = { questions: FormQuestion[]; grades: string[] }
/** Veritabanı yapılandırılmamışsa (yerel önizleme) kullanılan varsayılan form. */
export const defaultFormConfig: FormConfig = {
  questions: [
    { key: 'cevap_1', label: "Sizce Payas'ın en büyük çevre sorunu nedir? Neden?", required: true },
    { key: 'cevap_2', label: 'Bir sensörle (sıcaklık, nem, hava kalitesi, ses) neyi ölçerdiniz ve neden?', required: true },
    { key: 'cevap_3', label: 'Bu projeden ne bekliyorsunuz ve ekibe nasıl katkı sunabilirsiniz?', required: true },
    { key: 'cevap_4', label: 'Daha önce katıldığınız bilim, kodlama veya proje etkinlikleri varsa belirtiniz.', required: false },
  ],
  grades: [...allGrades],
}
export async function loadFormConfig(): Promise<FormConfig> {
  if (!supabase) return defaultFormConfig
  const [fields, settings] = await Promise.all([
    supabase.from('form_fields').select('key,label,required').eq('archived', false).order('sort_order').order('created_at'),
    supabase.from('form_settings').select('allowed_grades').eq('id', true).maybeSingle(),
  ])
  if (fields.error || settings.error) throw Error('Form yüklenemedi.')
  const grades = ((settings.data?.allowed_grades as number[] | undefined) ?? [9, 10, 11, 12]).map(String).filter(g => (allGrades as readonly string[]).includes(g)).sort((a, b) => Number(a) - Number(b))
  return { questions: fields.data as FormQuestion[], grades }
}
