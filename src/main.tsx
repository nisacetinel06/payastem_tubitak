import React, { Suspense, lazy } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { appPath } from './lib/basePath'
import './styles.css'
// /admin altındaki adresler hoca panelini açar; panel kodu ayrı dosyada yüklenir, öğrenci sayfasını ağırlaştırmaz.
const AdminApp = lazy(() => import('./admin/AdminApp'))
const path = appPath(location.pathname)
const isAdmin = path === '/admin' || path.startsWith('/admin/')
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode>{isAdmin ? <Suspense fallback={null}><AdminApp /></Suspense> : <App />}</React.StrictMode>)
