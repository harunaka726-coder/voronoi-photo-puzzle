import { useEffect, useMemo, useState } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Layout from './components/Layout'
import VoronoiPhotoPuzzle from './VoronoiPhotoPuzzle'
import HowToPage from './pages/HowToPage'
import { detectLang } from './i18n'

function AppShell() {
  const [langPref, setLangPref] = useState(() => localStorage.getItem('vpp-lang') || 'auto')
  const location = useLocation()
  const isHowTo = location.pathname === '/how-to'

  const lang = useMemo(() => {
    if (langPref === 'auto') return detectLang()
    return langPref
  }, [langPref])

  useEffect(() => {
    localStorage.setItem('vpp-lang', langPref)
    document.documentElement.lang = lang
  }, [langPref, lang])

  return (
    <Layout lang={lang} langPref={langPref} onLangPrefChange={setLangPref}>
      <div className={isHowTo ? 'view-hidden' : 'view-fill'} aria-hidden={isHowTo}>
        <VoronoiPhotoPuzzle lang={lang} />
      </div>
      {isHowTo && (
        <div className="view-fill">
          <HowToPage lang={lang} />
        </div>
      )}
      <Routes>
        <Route path="/" element={null} />
        <Route path="/play" element={null} />
        <Route path="/how-to" element={null} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}

export default function App() {
  return (
    <HashRouter>
      <AppShell />
    </HashRouter>
  )
}
