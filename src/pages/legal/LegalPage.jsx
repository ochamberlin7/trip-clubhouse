import { useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { PageHeader } from '../../components/ui'
import { TERMS, PRIVACY } from '../../lib/legal'

// Public /terms and /privacy pages (no sign-in needed: sign-up links here).
// The wording lives in lib/legal.js; this only lays it out.
const s = {
  page: { minHeight: '100vh', background: 'var(--stone)' },
  content: { maxWidth: 680, margin: '0 auto', padding: '0 16px 40px' },
  updated: { fontSize: 12.5, color: 'var(--slate)', margin: '0 0 12px' },
  intro: { fontSize: 15, lineHeight: 1.55, color: 'var(--ink)', margin: 0 },
  section: { marginTop: 12 },
  h2: { fontFamily: 'var(--font-serif)', fontSize: 16, fontWeight: 600, color: 'var(--primary)', margin: '0 0 6px' },
  p: { fontSize: 14.5, lineHeight: 1.55, color: 'var(--ink-2)', margin: '0 0 8px' },
  list: { fontSize: 14.5, lineHeight: 1.55, color: 'var(--ink-2)', margin: '0 0 8px', paddingLeft: 20 },
  li: { marginBottom: 4 },
  other: { marginTop: 16, fontSize: 14, color: 'var(--slate)', textAlign: 'center' },
  link: { color: 'var(--primary)', fontWeight: 600 },
}

export default function LegalPage({ doc }) {
  const navigate = useNavigate()
  const location = useLocation()
  const d = doc === 'privacy' ? PRIVACY : TERMS
  const other = doc === 'privacy' ? { to: '/terms', label: 'Terms of use' } : { to: '/privacy', label: 'Privacy policy' }

  useEffect(() => { window.scrollTo(0, 0) }, [doc])

  // Back goes where the reader came from; opened directly, it goes to sign in.
  const onBack = () => (location.key !== 'default' ? navigate(-1) : navigate('/login'))

  return (
    <div style={s.page}>
      <PageHeader eyebrow="Trip Clubhouse" title={d.title} onBack={onBack} />
      <main style={s.content}>
        <p style={s.updated}>Last updated {d.updated}</p>
        <div className="ds-card">
          <div className="ds-card-b">
            <p style={s.intro}>{d.intro}</p>
          </div>
        </div>
        {d.sections.map(sec => (
          <section key={sec.heading} className="ds-card" style={s.section}>
            <div className="ds-card-b">
              <h2 style={s.h2}>{sec.heading}</h2>
              {sec.body.map((b, i) => (typeof b === 'string'
                ? <p key={i} style={s.p}>{b}</p>
                : <ul key={i} style={s.list}>{b.list.map(item => <li key={item} style={s.li}>{item}</li>)}</ul>
              ))}
            </div>
          </section>
        ))}
        <p style={s.other}>
          See also the <Link to={other.to} replace style={s.link}>{other.label}</Link>.
        </p>
      </main>
    </div>
  )
}
