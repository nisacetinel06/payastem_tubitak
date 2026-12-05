// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

// Gerçek Supabase'e gitmeden oturum durumunu taklit eden sahte istemci.
const state = vi.hoisted(() => ({ session: null as null | { user: { id: string } }, isStaff: false, signOut: 0, queried: [] as string[] }))
vi.mock('./adminClient', async (orig) => {
  const real = await orig<typeof import('./adminClient')>()
  const query = (table: string) => {
    state.queried.push(table)
    const q: any = { select: () => q, eq: () => q, order: () => q, maybeSingle: async () => ({ data: state.isStaff ? { id: 'u1' } : null, error: null }), then: (r: any) => r({ data: [], error: null }) }
    return q
  }
  return { ...real, adminDb: {
    auth: { getSession: async () => ({ data: { session: state.session } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signOut: async () => { state.signOut++ } },
    from: query,
  } }
})
import AdminApp from './AdminApp'
import { usernameToEmail } from './adminClient'

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
window.scrollTo = () => {}
async function render(path: string) {
  history.replaceState(null, '', path)
  const el = document.createElement('div'); document.body.appendChild(el)
  const root = createRoot(el)
  await act(async () => { root.render(<AdminApp />) })
  await act(async () => { await new Promise(r => setTimeout(r, 0)) })
  return { el, unmount: () => act(() => root.unmount()) }
}
afterEach(() => { state.session = null; state.isStaff = false; state.signOut = 0; state.queried = []; document.body.innerHTML = '' })

describe('hoca paneli erişimi', () => {
  it('giriş yapılmadan /admin açılınca giriş ekranına yönlendirir ve veri istemez', async () => {
    const { el, unmount } = await render('/admin')
    expect(location.pathname).toBe('/admin/login')
    expect(el.textContent).toContain('Giriş yap')
    expect(el.textContent).not.toContain('Gelen başvurular')
    expect(state.queried).not.toContain('applications')
    await unmount()
  })
  it('giriş yapılmadan form ayarları ve başvuru detayı da açılmaz', async () => {
    for (const path of ['/admin/form', '/admin/basvuru/00000000-0000-0000-0000-000000000000']) {
      const { el, unmount } = await render(path)
      expect(location.pathname).toBe('/admin/login')
      expect(el.textContent).not.toContain('Başvuru formunu düzenle')
      await unmount()
    }
  })
  it('profili (yetkisi) olmayan oturumu kapatır', async () => {
    state.session = { user: { id: 'u2' } }
    const { el, unmount } = await render('/admin')
    expect(state.signOut).toBe(1)
    expect(location.pathname).toBe('/admin/login')
    expect(el.textContent).toContain('Giriş yap')
    await unmount()
  })
  it('yetkili hoca başvuru listesini görür', async () => {
    state.session = { user: { id: 'u1' } }; state.isStaff = true
    const { el, unmount } = await render('/admin/login')
    expect(location.pathname).toBe('/admin')
    expect(el.textContent).toContain('Gelen başvurular')
    await unmount()
  })
  it('kullanıcı adını e-postaya çevirir', () => {
    expect(usernameToEmail(' Admin ')).toBe('admin@payastem.local')
    expect(usernameToEmail('hoca@okul.edu.tr')).toBe('hoca@okul.edu.tr')
  })
})
