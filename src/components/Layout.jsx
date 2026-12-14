import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { LANGS, t } from '../i18n'

const PRIVACY_URL =
  'https://harunaka726-coder.github.io/voronoi-photo-puzzle/privacy-policy.html'

function IconGlobe({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  )
}

function IconHelp({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <path d="M12 17h.01" />
    </svg>
  )
}

export default function Layout({
  lang,
  langPref,
  onLangPrefChange,
  children,
  toolbar,
}) {
  const [langOpen, setLangOpen] = useState(false)
  const langRef = useRef(null)
  const location = useLocation()

  useEffect(() => {
    const onDoc = (e) => {
      if (langRef.current && !langRef.current.contains(e.target)) setLangOpen(false)
    }
    document.addEventListener('pointerdown', onDoc)
    return () => document.removeEventListener('pointerdown', onDoc)
  }, [])

  return (
    <div className="app-shell">
      <header className="app-header">
        <Link to="/" className="brand" aria-label={t(lang, 'appName')}>
          <span className="brand-mark" aria-hidden>
            <span style={{ background: '#456D22', gridRow: '1 / 3' }} />
            <span style={{ background: '#FDBB02' }} />
            <span className="brand-mark-split">
              <span style={{ background: '#F96441' }} />
              <span style={{ background: '#3B5E95' }} />
            </span>
          </span>
          <span className="brand-title">{t(lang, 'appName')}</span>
        </Link>

        <div className="header-actions">
          {toolbar}

          <div className="lang-wrap" ref={langRef}>
            <button
              type="button"
              className="icon-btn"
              aria-label={t(lang, 'language')}
              aria-expanded={langOpen}
              title={t(lang, 'language')}
              onClick={() => setLangOpen((v) => !v)}
              style={{ background: '#FAF8F2', color: '#3B5E95' }}
            >
              <IconGlobe />
            </button>
            {langOpen && (
              <div className="lang-menu" role="listbox">
                <button
                  type="button"
                  role="option"
                  aria-selected={langPref === 'auto'}
                  className={langPref === 'auto' ? 'active' : ''}
                  onClick={() => {
                    onLangPrefChange('auto')
                    setLangOpen(false)
                  }}
                >
                  {t(lang, 'auto')}
                </button>
                {LANGS.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    role="option"
                    aria-selected={langPref === l.id}
                    className={langPref === l.id ? 'active' : ''}
                    onClick={() => {
                      onLangPrefChange(l.id)
                      setLangOpen(false)
                    }}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <Link
            to="/how-to"
            className="icon-btn"
            aria-label={t(lang, 'howTo')}
            title={t(lang, 'howTo')}
            style={{ background: '#FAF8F2', color: '#456D22' }}
          >
            <IconHelp />
          </Link>
        </div>
      </header>

      <main className="app-main" key={location.pathname}>
        {children}
      </main>

      <div className="ad-slot" aria-hidden="true">
        <div className="ad-slot-inner" />
      </div>

      <footer className="app-footer">
        <nav className="footer-links">
          <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer">
            {t(lang, 'privacy')}
          </a>
          <a href="https://harunakajima.com/contact/" target="_blank" rel="noopener noreferrer">
            {t(lang, 'contact')}
          </a>
          <a href="https://harunakajima.com/" target="_blank" rel="noopener noreferrer">
            {t(lang, 'otherWorks')}
          </a>
        </nav>
        <p className="footer-copy">© 2026 Haru Nakajima</p>
      </footer>
    </div>
  )
}

export { PRIVACY_URL }
