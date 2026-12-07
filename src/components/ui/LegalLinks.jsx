import { Link } from 'react-router-dom'

// Quiet "Terms of use · Privacy policy" row for the foot of a page (Profile, Your
// clubhouse). Links open the public /terms and /privacy pages.
const s = {
  row: { display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 6, padding: '16px 0 8px', fontSize: 12.5, color: 'var(--slate)' },
  link: { color: 'var(--slate)', textDecoration: 'underline', textUnderlineOffset: 2, padding: '4px 0' },
}

export default function LegalLinks({ style }) {
  return (
    <nav aria-label="Legal" style={{ ...s.row, ...style }}>
      <Link to="/terms" style={s.link}>Terms of use</Link>
      <span aria-hidden="true">·</span>
      <Link to="/privacy" style={s.link}>Privacy policy</Link>
    </nav>
  )
}
