import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { t } from '../i18n'

export default function HowToPage({ lang, setToolbar }) {
  useEffect(() => {
    setToolbar?.(null)
  }, [setToolbar])

  const steps = t(lang, 'howToSteps') || []

  return (
    <div className="page-card">
      <h2>{t(lang, 'howToTitle')}</h2>
      <p className="page-lead">{t(lang, 'howToIntro')}</p>
      <ol className="how-steps">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <Link to="/" className="text-btn">
        {t(lang, 'backHome')}
      </Link>
    </div>
  )
}
