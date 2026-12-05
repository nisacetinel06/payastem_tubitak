import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'

// ALLOWED_ORIGIN: tek origin veya virgülle ayrılmış liste (ör. "http://localhost:5173,https://basvuru.ornek.org").
// Tanımsızsa '*' kullanılır; canlıda mutlaka ayarlanmalıdır.
const allowedOrigins = (Deno.env.get('ALLOWED_ORIGIN') ?? '*').split(',').map(o=>o.trim().replace(/\/+$/,'')).filter(Boolean)
function corsOrigin(req: Request) {
  if (allowedOrigins.length===0 || allowedOrigins.includes('*')) return '*'
  const origin = req.headers.get('origin')
  return origin && allowedOrigins.includes(origin) ? origin : allowedOrigins[0]
}
const baseHeaders = { 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
const districts = ['Altınözü','Antakya','Arsuz','Belen','Defne','Dörtyol','Erzin','Hassa','İskenderun','Kırıkhan','Kumlu','Payas','Reyhanlı','Samandağ','Yayladağı'] as const
function isValidTCKimlik(value: string) {
  if (!/^\d{11}$/.test(value) || value[0] === '0') return false
  const d = [...value].map(Number); const odd = d[0]+d[2]+d[4]+d[6]+d[8]; const even = d[1]+d[3]+d[5]+d[7]
  return (odd*7-even)%10===d[9] && d.slice(0,10).reduce((a,b)=>a+b,0)%10===d[10]
}
const countWords = (s: string) => s.trim() ? s.trim().split(/\s+/u).length : 0
const schema = z.object({
  tc_kimlik_no:z.string().refine(isValidTCKimlik), ad_soyad:z.string().trim().min(3).max(100), okul:z.string().trim().min(2).max(160), sinif:z.enum(['9','10','11','12']), ilce:z.enum(districts),
  ogrenci_telefon:z.string().regex(/^05\d{9}$/), veli_ad_soyad:z.string().trim().min(3).max(100), veli_telefon:z.string().regex(/^05\d{9}$/),
  lgs_puani:z.number().finite().min(0).max(500), answers:z.record(z.string().max(64), z.string().max(3000)).default({}), deneyim:z.enum(['yok','baslangic','orta']),
  taahhut_katilim:z.literal(true), veli_izni:z.literal(true), ulasim_beyani:z.literal(true), kvkk_onay:z.literal(true), turnstile_token:z.string().min(1).max(2048),
})
// Form soruları veritabanından (form_fields) okunur; yalnızca aktif sorular kaydedilir.
type FormField = { key:string; required:boolean }
function checkAnswers(fields:FormField[], raw:Record<string,string>) {
  const answers:Record<string,string> = {}
  for (const f of fields) {
    const value = (raw[f.key] ?? '').trim()
    if (f.required && !value) return null
    if (countWords(value) > 100) return null
    if (value) answers[f.key] = value
  }
  return answers
}
function reference() { const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let code='CD-'; for(let i=0;i<6;i++) code+=chars[Math.floor(Math.random()*chars.length)]; return code }
async function sha256(value:string){const bytes=new TextEncoder().encode(value);const digest=await crypto.subtle.digest('SHA-256',bytes);return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('')}
Deno.serve(async req=>{
  const headers = { ...baseHeaders, 'Access-Control-Allow-Origin': corsOrigin(req), 'Vary': 'Origin' }
  const json = (status:number, body:Record<string,unknown>) => new Response(JSON.stringify(body), {status,headers})
  if(req.method==='OPTIONS') return new Response('ok',{headers})
  if(req.method!=='POST') return json(405,{message:'Yöntem desteklenmiyor.'})
  try {
    const supabaseUrl=Deno.env.get('SUPABASE_URL')!, serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase=createClient(supabaseUrl,serviceKey,{auth:{persistSession:false}})
    const forwarded=req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
    const ipHash=await sha256(`${Deno.env.get('RATE_LIMIT_SALT') ?? serviceKey}:${forwarded}`)
    const {data:allowed,error:rateError}=await supabase.rpc('allow_application_submission',{p_ip_hash:ipHash,p_max:5})
    if(rateError) return json(503,{message:'Başvuru sistemi geçici olarak kullanılamıyor.'})
    if(!allowed) return json(429,{message:'Çok sık başvuru denemesi yaptınız. Bir dakika sonra yeniden deneyin.'})
    let raw:unknown; try {raw=await req.json()} catch {return json(400,{message:'Başvuru bilgileri okunamadı.'})}
    // Eski sürüm istemciler cevap_1..4 alanlarını üst düzeyde gönderebilir.
    if(raw&&typeof raw==='object'&&!('answers' in raw)){const r=raw as Record<string,unknown>;r.answers=Object.fromEntries(['cevap_1','cevap_2','cevap_3','cevap_4'].filter(k=>typeof r[k]==='string').map(k=>[k,r[k]]))}
    const parsed=schema.safeParse(raw)
    if(!parsed.success) return json(400,{message:'Bilgileri kontrol edin. Yanıtlar en fazla 100 kelime olmalıdır.'})
    const [{data:fields,error:fieldsError},{data:settings,error:settingsError}]=await Promise.all([
      supabase.from('form_fields').select('key,required').eq('archived',false),
      supabase.from('form_settings').select('allowed_grades').eq('id',true).maybeSingle(),
    ])
    if(fieldsError||settingsError) return json(503,{message:'Başvuru sistemi geçici olarak kullanılamıyor.'})
    const grades=(settings?.allowed_grades as number[]|undefined)??[9,10,11,12]
    if(!grades.includes(Number(parsed.data.sinif))) return json(400,{message:'Seçtiğiniz sınıf bu programa başvuramaz.'})
    const answers=checkAnswers((fields??[]) as FormField[], parsed.data.answers)
    if(!answers) return json(400,{message:'Zorunlu soruları yanıtlayın. Yanıtlar en fazla 100 kelime olmalıdır.'})
    const data=parsed.data; const secret=Deno.env.get('TURNSTILE_SECRET_KEY')
    if(!secret) return json(503,{message:'Güvenlik doğrulaması yapılandırılmamış.'})
    const verify=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({secret,response:data.turnstile_token,remoteip:forwarded})})
    const verification=await verify.json()
    if(!verification.success) return json(400,{message:'Güvenlik doğrulaması başarısız. Lütfen yeniden deneyin.'})
    const bypass=Deno.env.get('BYPASS_APPLICATION_DATES')==='true'
    const now=new Date(), opens=new Date('2027-02-01T00:00:00+03:00'), closes=new Date('2027-03-16T00:00:00+03:00')
    if(!bypass&&(now<opens||now>=closes)) return json(403,{message:now<opens?'Başvurular 01 Şubat 2027’de başlayacaktır.':'Başvurular sona ermiştir.'})
    const {turnstile_token,answers:_rawAnswers,...application}=data
    const row={...application,answers,referans_kodu:reference(),sinif:Number(application.sinif)}
    const {data:saved,error}=await supabase.from('applications').insert(row).select('referans_kodu').single()
    if(error?.code==='23505'&&error.message.includes('tc_kimlik_no')) return json(409,{code:'duplicate',message:'Bu kimlik numarası ile daha önce başvuru yapılmış.'})
    if(error) return json(400,{message:'Başvuru kaydedilemedi. Bilgilerinizi kontrol edip yeniden deneyin.'})
    return json(201,{reference:saved.referans_kodu})
  } catch { return json(500,{message:'Beklenmeyen bir sunucu hatası oluştu.'}) }
})
