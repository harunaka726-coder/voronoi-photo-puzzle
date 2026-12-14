import { useEffect, useMemo, useState } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import VoronoiPhotoPuzzle from './VoronoiPhotoPuzzle'
import HowToPage from './pages/HowToPage'
import { detectLang } from './i18n'

function AppShell() {
  const [langPref, setLangPref] = useState(() => localStorage.getItem('vpp-lang') || 'auto')
  const [toolbar, setToolbar] = useState(null)

  const lang = useMemo(() => {
    if (langPref === 'auto') return detectLang()
    return langPref
  }, [langPref])

  useEffect(() => {
    localStorage.setItem('vpp-lang', langPref)
    document.documentElement.lang = lang
  }, [langPref, lang])

  const onLangPrefChange = (next) => setLangPref(next)

  return (
    <Layout
      lang={lang}
      langPref={langPref}
      onLangPrefChange={onLangPrefChange}
      toolbar={toolbar}
    >
      <Routes>
        <Route path="/" element={<VoronoiPhotoPuzzle lang={lang} setToolbar={setToolbar} />} />
        <Route path="/play" element={<VoronoiPhotoPuzzle lang={lang} setToolbar={setToolbar} />} />
        <Route path="/how-to" element={<HowToPage lang={lang} setToolbar={setToolbar} />} />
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
