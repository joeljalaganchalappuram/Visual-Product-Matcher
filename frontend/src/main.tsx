import React, { useEffect, useMemo, useState } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import Docs from './Docs'
import './index.css'

function Router() {
  const [hash, setHash] = useState<string>(window.location.hash || '#/')

  useEffect(() => {
    const onHash = () => setHash(window.location.hash || '#/')
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const page = useMemo(() => {
    const route = (hash.startsWith('#') ? hash.slice(1) : hash) || '/'
    if (route.startsWith('/docs')) return <Docs />
    return <App />
  }, [hash])

  return page
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Router />
  </React.StrictMode>
)
