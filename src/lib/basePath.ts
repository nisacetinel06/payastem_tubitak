// Site bir alt klasörde yayınlanabilir (ör. GitHub Pages: /payastem_tubitak/).
// Uygulama içi yollar her zaman "/admin" gibi kökten yazılır; bu yardımcılar ön eki ekler/çıkarır.
const BASE = import.meta.env.BASE_URL.replace(/\/+$/, '')

export const appPath = (p: string) => (BASE && (p === BASE || p.startsWith(BASE + '/')) ? p.slice(BASE.length) || '/' : p)
export const fullPath = (p: string) => BASE + p
export const asset = (p: string) => import.meta.env.BASE_URL + p.replace(/^\/+/, '')
