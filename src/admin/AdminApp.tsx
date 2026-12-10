import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowLeft, ArrowUp, Check, FileText, LockKeyhole, LogOut, Plus, RotateCcw, Save, Search, Settings, Sprout, Trash2 } from 'lucide-react'
import { adminDb, usernameToEmail } from './adminClient'
import { allGrades, districts } from '../lib/validators'
import { appPath, fullPath } from '../lib/basePath'
import './admin.css'

// Yetki kontrolü sunucudadır (Supabase RLS: yalnızca profiles kaydı olan hesap okur/yazar).
// Bu ekranlar yalnızca arayüzdür; oturumsuz istekler veritabanından 401 alır.

type Route = { name: 'login' } | { name: 'list' } | { name: 'detail'; id: string } | { name: 'form' }
function parseRoute(path: string): Route {
  if (path.startsWith('/admin/login')) return { name: 'login' }
  if (path.startsWith('/admin/form')) return { name: 'form' }
  const m = /^\/admin\/basvuru\/([0-9a-f-]{36})/.exec(path)
  return m ? { name: 'detail', id: m[1] } : { name: 'list' }
}
function routePath(r: Route) {
  return r.name === 'login' ? '/admin/login' : r.name === 'form' ? '/admin/form' : r.name === 'detail' ? `/admin/basvuru/${r.id}` : '/admin'
}

type Field = { id: string; key: string; label: string; required: boolean; sort_order: number; archived: boolean }
type ApplicationRow = {
  id: string; created_at: string; referans_kodu: string; tc_kimlik_no: string; ad_soyad: string; okul: string; sinif: number; ilce: string
  ogrenci_telefon: string; veli_ad_soyad: string; veli_telefon: string; lgs_puani: number; deneyim: string
  taahhut_katilim: boolean; veli_izni: boolean; ulasim_beyani: boolean; kvkk_onay: boolean; answers: Record<string, string> | null
}
const experience: Record<string, string> = { yok: 'Yok', baslangic: 'Başlangıç', orta: 'Orta' }
const fmtDate = (s: string) => new Date(s).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' })
const fmtPhone = (d: string) => d.length === 11 ? `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7, 9)} ${d.slice(9)}` : d
const norm = (s: string) => s.toLocaleLowerCase('tr-TR')

async function isStaff(userId: string) {
  if (!adminDb) return false
  const { data, error } = await adminDb.from('profiles').select('id').eq('id', userId).maybeSingle()
  return !error && !!data
}

export default function AdminApp() {
  const [route, setRoute] = useState<Route>(() => parseRoute(appPath(location.pathname)))
  const [auth, setAuth] = useState<'checking' | 'out' | 'in'>('checking')
  const go = useCallback((r: Route, replace = false) => {
    const path = fullPath(routePath(r))
    if (location.pathname !== path) history[replace ? 'replaceState' : 'pushState'](null, '', path)
    setRoute(r)
    window.scrollTo(0, 0)
  }, [])

  useEffect(() => {
    document.title = 'Yönetim Paneli | PayaStem'
    const robots = document.createElement('meta'); robots.name = 'robots'; robots.content = 'noindex,nofollow'; document.head.appendChild(robots)
    const onPop = () => setRoute(parseRoute(appPath(location.pathname)))
    window.addEventListener('popstate', onPop)
    return () => { window.removeEventListener('popstate', onPop); robots.remove() }
  }, [])

  useEffect(() => {
    if (!adminDb) { setAuth('out'); return }
    adminDb.auth.getSession().then(async ({ data }) => {
      const uid = data.session?.user.id
      if (uid && await isStaff(uid)) setAuth('in')
      else { if (uid) await adminDb!.auth.signOut(); setAuth('out') }
    })
    const { data } = adminDb.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') setAuth('out') })
    return () => data.subscription.unsubscribe()
  }, [])

  // Oturum yoksa her /admin adresi giriş ekranına, oturum varsa giriş ekranı listeye yönlenir.
  useEffect(() => {
    if (auth === 'out' && route.name !== 'login') go({ name: 'login' }, true)
    if (auth === 'in' && route.name === 'login') go({ name: 'list' }, true)
  }, [auth, route.name, go])

  if (auth === 'checking') return <div className="adm-center"><span className="spinner adm-spinner" /></div>
  if (auth === 'out' || route.name === 'login') return <Login onDone={() => setAuth('in')} />
  return (
    <div className="adm-shell">
      <header className="adm-top">
        <div className="brand"><span className="brand-mark"><Sprout size={22} /></span><span>PAYA<b>STEM</b></span><i /><small>HOCA PANELİ</small></div>
        <nav className="adm-nav">
          <button className={route.name !== 'form' ? 'active' : ''} onClick={() => go({ name: 'list' })}><FileText size={16} /> Başvurular</button>
          <button className={route.name === 'form' ? 'active' : ''} onClick={() => go({ name: 'form' })}><Settings size={16} /> Form ayarları</button>
          <button onClick={() => adminDb?.auth.signOut()}><LogOut size={16} /> Çıkış</button>
        </nav>
      </header>
      <main className="adm-main">
        {route.name === 'list' && <ApplicationList onOpen={id => go({ name: 'detail', id })} />}
        {route.name === 'detail' && <ApplicationDetail id={route.id} onBack={() => go({ name: 'list' })} />}
        {route.name === 'form' && <FormSettings />}
      </main>
    </div>
  )
}

function Login({ onDone }: { onDone: () => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!adminDb) { setError('Sistem yapılandırılmamış.'); return }
    setBusy(true); setError('')
    const { data, error } = await adminDb.auth.signInWithPassword({ email: usernameToEmail(username), password })
    if (error || !data.user) { setError('Kullanıcı adı veya şifre hatalı.'); setBusy(false); return }
    if (!await isStaff(data.user.id)) { await adminDb.auth.signOut(); setError('Bu hesabın panele erişim yetkisi yok.'); setBusy(false); return }
    setBusy(false); onDone()
  }
  return (
    <div className="adm-center">
      <form className="adm-login" onSubmit={submit}>
        <span className="modal-icon"><LockKeyhole /></span>
        <p className="eyebrow">PAYASTEM · HOCA PANELİ</p>
        <h1>Giriş yap</h1>
        <div className="field"><label htmlFor="adm-user">Kullanıcı adı</label><input id="adm-user" autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} required /></div>
        <div className="field"><label htmlFor="adm-pass">Şifre</label><input id="adm-pass" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required /></div>
        {error && <div className="submit-error" role="alert">{error}</div>}
        <button className="submit-button" disabled={busy}>{busy ? <><span className="spinner" /> Giriş yapılıyor…</> : 'Giriş yap'}</button>
      </form>
    </div>
  )
}

function ApplicationList({ onOpen }: { onOpen: (id: string) => void }) {
  const [rows, setRows] = useState<ApplicationRow[] | null>(null)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [grade, setGrade] = useState('')
  const [district, setDistrict] = useState('')
  useEffect(() => {
    adminDb!.from('applications').select('id,created_at,referans_kodu,tc_kimlik_no,ad_soyad,okul,sinif,ilce,lgs_puani').order('created_at', { ascending: false })
      .then(({ data, error }) => { if (error) setError('Başvurular yüklenemedi.'); else setRows(data as ApplicationRow[]) })
  }, [])
  const filtered = useMemo(() => {
    const term = norm(q.trim())
    return (rows ?? []).filter(r =>
      (!grade || String(r.sinif) === grade) && (!district || r.ilce === district) &&
      (!term || [r.ad_soyad, r.okul, r.tc_kimlik_no, r.referans_kodu].some(v => norm(v).includes(term))))
  }, [rows, q, grade, district])
  return (
    <section>
      <div className="adm-head"><div><p className="eyebrow">BAŞVURULAR</p><h1>Gelen başvurular</h1></div>{rows && <span className="adm-count">{filtered.length} / {rows.length} başvuru</span>}</div>
      <div className="adm-filters">
        <label className="adm-search"><Search size={16} /><input placeholder="Ad, okul, T.C. veya referans kodu ara" value={q} onChange={e => setQ(e.target.value)} /></label>
        <select value={grade} onChange={e => setGrade(e.target.value)} aria-label="Sınıf"><option value="">Tüm sınıflar</option>{allGrades.map(g => <option key={g} value={g}>{g}. sınıf</option>)}</select>
        <select value={district} onChange={e => setDistrict(e.target.value)} aria-label="İlçe"><option value="">Tüm ilçeler</option>{districts.map(d => <option key={d}>{d}</option>)}</select>
      </div>
      {error && <div className="submit-error">{error}</div>}
      {!rows && !error && <p className="adm-muted">Yükleniyor…</p>}
      {rows && filtered.length === 0 && <p className="adm-muted">{rows.length ? 'Aramaya uygun başvuru yok.' : 'Henüz başvuru yok.'}</p>}
      {filtered.length > 0 && (
        <div className="adm-table-wrap"><table className="adm-table">
          <thead><tr><th>Tarih</th><th>Ad soyad</th><th>Okul</th><th>Sınıf</th><th>İlçe</th><th>LGS</th><th>Referans</th></tr></thead>
          <tbody>{filtered.map(r => (
            <tr key={r.id} onClick={() => onOpen(r.id)} tabIndex={0} onKeyDown={e => { if (e.key === 'Enter') onOpen(r.id) }}>
              <td>{fmtDate(r.created_at)}</td><td><b>{r.ad_soyad}</b></td><td>{r.okul}</td><td>{r.sinif}</td><td>{r.ilce}</td><td>{r.lgs_puani}</td><td><code>{r.referans_kodu}</code></td>
            </tr>))}</tbody>
        </table></div>
      )}
    </section>
  )
}

function ApplicationDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const [row, setRow] = useState<ApplicationRow | null>(null)
  const [fields, setFields] = useState<Field[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    Promise.all([
      adminDb!.from('applications').select('*').eq('id', id).maybeSingle(),
      adminDb!.from('form_fields').select('id,key,label,required,sort_order,archived').order('sort_order'),
    ]).then(([a, f]) => {
      if (a.error || !a.data) setError('Başvuru bulunamadı.')
      else { setRow(a.data as ApplicationRow); setFields((f.data ?? []) as Field[]) }
    })
  }, [id])
  if (error) return <section><button className="adm-back" onClick={onBack}><ArrowLeft size={16} /> Listeye dön</button><div className="submit-error">{error}</div></section>
  if (!row) return <p className="adm-muted">Yükleniyor…</p>
  const answers = row.answers ?? {}
  // Önce güncel sorular (sırasıyla), sonra kaldırılmış veya bilinmeyen sorulara verilmiş cevaplar.
  const known = new Map(fields.map(f => [f.key, f]))
  const items = [
    ...fields.filter(f => !f.archived).map(f => ({ key: f.key, label: f.label, removed: false })),
    ...Object.keys(answers).filter(k => !known.get(k) || known.get(k)!.archived).map(k => ({ key: k, label: known.get(k)?.label ?? k, removed: true })),
  ]
  const info: [string, string][] = [
    ['T.C. Kimlik No', row.tc_kimlik_no], ['Okul', row.okul], ['Sınıf', `${row.sinif}. sınıf`], ['İlçe', row.ilce],
    ['Öğrenci telefonu', fmtPhone(row.ogrenci_telefon)], ['Veli adı soyadı', row.veli_ad_soyad], ['Veli telefonu', fmtPhone(row.veli_telefon)],
    ['LGS puanı', String(row.lgs_puani)], ['Kodlama deneyimi', experience[row.deneyim] ?? row.deneyim], ['Başvuru tarihi', fmtDate(row.created_at)],
  ]
  const consents: [string, boolean][] = [['Katılım taahhüdü', row.taahhut_katilim], ['Veli izni', row.veli_izni], ['Ulaşım beyanı', row.ulasim_beyani], ['KVKK onayı', row.kvkk_onay]]
  return (
    <section>
      <button className="adm-back" onClick={onBack}><ArrowLeft size={16} /> Listeye dön</button>
      <div className="adm-head"><div><p className="eyebrow">BAŞVURU · {row.referans_kodu}</p><h1>{row.ad_soyad}</h1></div></div>
      <div className="adm-card"><h2>Kişisel bilgiler</h2><dl className="adm-info">{info.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <div className="adm-consents">{consents.map(([k, v]) => <span key={k} className={v ? 'ok' : ''}>{v && <Check size={14} />} {k}</span>)}</div></div>
      <div className="adm-card"><h2>Sorulara verilen yanıtlar</h2>
        {items.length === 0 && <p className="adm-muted">Yanıt yok.</p>}
        {items.map(it => (
          <div className="adm-answer" key={it.key}>
            <h3>{it.label}{it.removed && <span className="adm-tag">kaldırılmış soru</span>}</h3>
            <p>{answers[it.key]?.trim() || <i className="adm-muted">Yanıt verilmemiş</i>}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

function FormSettings() {
  const [fields, setFields] = useState<Field[] | null>(null)
  const [grades, setGrades] = useState<string[]>([])
  const [savedGrades, setSavedGrades] = useState<string[]>([])
  const [drafts, setDrafts] = useState<Record<string, { label: string; required: boolean }>>({})
  const [newLabel, setNewLabel] = useState('')
  const [newRequired, setNewRequired] = useState(true)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [f, s] = await Promise.all([
      adminDb!.from('form_fields').select('id,key,label,required,sort_order,archived').order('sort_order').order('created_at'),
      adminDb!.from('form_settings').select('allowed_grades').eq('id', true).maybeSingle(),
    ])
    if (f.error || s.error) { setMsg({ ok: false, text: 'Form ayarları yüklenemedi.' }); return }
    setFields(f.data as Field[]); setDrafts({})
    const g = ((s.data?.allowed_grades as number[] | undefined) ?? []).map(String)
    setGrades(g); setSavedGrades(g)
  }, [])
  useEffect(() => { load() }, [load])

  // Her değişiklik sunucuya gönderilir; RLS yetkisiz isteği reddeder.
  const run = async (action: () => PromiseLike<{ error: unknown }>[], okText: string) => {
    setBusy(true); setMsg(null)
    const results = await Promise.all(action())
    const failed = results.some(r => r.error)
    setMsg(failed ? { ok: false, text: 'Kaydedilemedi. Oturumunuz kapanmış olabilir; sayfayı yenileyip tekrar deneyin.' } : { ok: true, text: okText })
    await load(); setBusy(false)
  }
  const active = (fields ?? []).filter(f => !f.archived)
  const archived = (fields ?? []).filter(f => f.archived)
  const now = () => new Date().toISOString()

  const saveGrades = () => {
    if (grades.length === 0) { setMsg({ ok: false, text: 'En az bir sınıf seçili olmalı.' }); return }
    run(() => [adminDb!.from('form_settings').update({ allowed_grades: grades.map(Number), updated_at: now() }).eq('id', true)], 'Başvurabilecek sınıflar kaydedildi.')
  }
  const saveField = (f: Field) => {
    const d = drafts[f.id]; if (!d) return
    if (d.label.trim().length < 3) { setMsg({ ok: false, text: 'Soru metni en az 3 karakter olmalı.' }); return }
    run(() => [adminDb!.from('form_fields').update({ label: d.label.trim(), required: d.required, updated_at: now() }).eq('id', f.id)], 'Soru güncellendi.')
  }
  const move = (index: number, dir: -1 | 1) => {
    const order = [...active]; const target = index + dir
    if (target < 0 || target >= order.length) return
    ;[order[index], order[target]] = [order[target], order[index]]
    run(() => order.map((f, i) => ({ f, i })).filter(({ f, i }) => f.sort_order !== i + 1)
      .map(({ f, i }) => adminDb!.from('form_fields').update({ sort_order: i + 1, updated_at: now() }).eq('id', f.id)), 'Sıralama güncellendi.')
  }
  const archive = (f: Field) => {
    if (!confirm(`"${f.label}" sorusu formdan kaldırılsın mı?\n\nDaha önce bu soruya verilmiş yanıtlar silinmez, başvuru detayında görünmeye devam eder.`)) return
    run(() => [adminDb!.from('form_fields').update({ archived: true, updated_at: now() }).eq('id', f.id)], 'Soru formdan kaldırıldı. Eski yanıtlar korunuyor.')
  }
  const restore = (f: Field) => run(() => [adminDb!.from('form_fields').update({ archived: false, sort_order: active.length + 1, updated_at: now() }).eq('id', f.id)], 'Soru forma geri eklendi.')
  const add = (e: FormEvent) => {
    e.preventDefault()
    if (newLabel.trim().length < 3) { setMsg({ ok: false, text: 'Soru metni en az 3 karakter olmalı.' }); return }
    const key = `soru_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
    const maxOrder = Math.max(0, ...(fields ?? []).map(f => f.sort_order))
    run(() => [adminDb!.from('form_fields').insert({ key, label: newLabel.trim(), required: newRequired, sort_order: maxOrder + 1 })], 'Yeni soru eklendi.')
      .then(() => { setNewLabel(''); setNewRequired(true) })
  }

  if (!fields) return msg ? <div className="submit-error">{msg.text}</div> : <p className="adm-muted">Yükleniyor…</p>
  const gradesDirty = [...grades].sort().join() !== [...savedGrades].sort().join()
  return (
    <section>
      <div className="adm-head"><div><p className="eyebrow">FORM AYARLARI</p><h1>Başvuru formunu düzenle</h1></div></div>
      <p className="adm-muted adm-lead">Burada yaptığınız değişiklikler öğrenci başvuru formuna hemen yansır. Kişisel bilgiler, onaylar ve KVKK bölümü sabittir.</p>
      {msg && <div className={msg.ok ? 'adm-ok' : 'submit-error'} role="status">{msg.text}</div>}

      <div className="adm-card">
        <h2>Başvurabilecek sınıflar</h2>
        <p className="adm-muted">İşareti kaldırılan sınıf, başvuru formundaki sınıf listesinden çıkar ve sunucu bu sınıftan başvuru kabul etmez.</p>
        <div className="radio-row">{allGrades.map(g => (
          <label className="radio-card" key={g}><input type="checkbox" checked={grades.includes(g)} onChange={e => setGrades(e.target.checked ? [...grades, g] : grades.filter(x => x !== g))} /><span>{g}. sınıf</span></label>
        ))}</div>
        <button className="adm-btn primary" disabled={busy || !gradesDirty} onClick={saveGrades}><Save size={15} /> Sınıfları kaydet</button>
      </div>

      <div className="adm-card">
        <h2>Sorular</h2>
        <p className="adm-muted">Öğrenciler her soruya en fazla 100 kelimeyle yanıt verir. Soru metnini değiştirmek, o soruya daha önce verilmiş yanıtların başlığını da değiştirir; tamamen farklı bir soru için yeni soru ekleyin.</p>
        {active.length === 0 && <p className="adm-muted">Formda soru yok.</p>}
        {active.map((f, i) => {
          const d = drafts[f.id] ?? { label: f.label, required: f.required }
          const dirty = d.label !== f.label || d.required !== f.required
          return (
            <div className="adm-question" key={f.id}>
              <span className="adm-qnum">{i + 1}</span>
              <div className="adm-qbody">
                <textarea className="adm-input" rows={2} value={d.label} onChange={e => setDrafts({ ...drafts, [f.id]: { ...d, label: e.target.value } })} aria-label={`${i + 1}. soru metni`} />
                <div className="adm-qactions">
                  <label className="consent"><input type="checkbox" checked={d.required} onChange={e => setDrafts({ ...drafts, [f.id]: { ...d, required: e.target.checked } })} /><span>Zorunlu</span></label>
                  <span className="adm-spacer" />
                  {dirty && <button className="adm-btn primary" disabled={busy} onClick={() => saveField(f)}><Save size={15} /> Kaydet</button>}
                  <button className="adm-btn icon" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label="Yukarı taşı"><ArrowUp size={15} /></button>
                  <button className="adm-btn icon" disabled={busy || i === active.length - 1} onClick={() => move(i, 1)} aria-label="Aşağı taşı"><ArrowDown size={15} /></button>
                  <button className="adm-btn danger" disabled={busy} onClick={() => archive(f)}><Trash2 size={15} /> Sil</button>
                </div>
              </div>
            </div>
          )
        })}
        <form className="adm-add" onSubmit={add}>
          <h3>Yeni soru ekle</h3>
          <textarea className="adm-input" rows={2} placeholder="Soru metnini yazın" value={newLabel} onChange={e => setNewLabel(e.target.value)} />
          <div className="adm-qactions">
            <label className="consent"><input type="checkbox" checked={newRequired} onChange={e => setNewRequired(e.target.checked)} /><span>Zorunlu</span></label>
            <span className="adm-spacer" />
            <button className="adm-btn primary" disabled={busy}><Plus size={15} /> Soruyu ekle</button>
          </div>
        </form>
      </div>

      {archived.length > 0 && (
        <div className="adm-card">
          <h2>Kaldırılan sorular</h2>
          <p className="adm-muted">Bu sorulara verilmiş eski yanıtlar başvuru detaylarında görünmeye devam eder.</p>
          {archived.map(f => (
            <div className="adm-archived" key={f.id}><span>{f.label}</span><button className="adm-btn" disabled={busy} onClick={() => restore(f)}><RotateCcw size={15} /> Geri ekle</button></div>
          ))}
        </div>
      )}
    </section>
  )
}
