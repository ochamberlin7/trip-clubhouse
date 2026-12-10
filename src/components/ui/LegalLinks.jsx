import { Link } from 'react-router-dom'

// Quiet "Terms of use · Privacy policy" row for the foot of a page (Profile, Your
// clubhouse, Login). Links open the public /terms and /privacy pages. Pass onAbout to
// add an "About" link at the front (Login uses it to open the demo video), and
// onTips for a "Welcome tips" link (Your clubhouse uses it to reopen the tips).
const s = {
  row: { display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 6, padding: '16px 0 8px', fontSize: 12.5, color: 'var(--slate)' },
  link: { color: 'var(--slate)', textDecoration: 'underline', textUnderlineOffset: 2, padding: '4px 0' },
  button: { background: 'none', border: 'none', font: 'inherit', cursor: 'pointer' },
}

export default function LegalLinks({ style, onAbout, onTips }) {
  return (
    <nav aria-label="About and legal" style={{ ...s.row, ...style }}>
      {onAbout && (
        <>
          <button type="button" onClick={onAbout} style={{ ...s.link, ...s.button }}>About</button>
          <span aria-hidden="true">·</span>
        </>
      )}
      {onTips && (
        <>
          <button type="button" onClick={onTips} style={{ ...s.link, ...s.button }}>Welcome tips</button>
          <span aria-hidden="true">·</span>
        </>
      )}
      <Link to="/terms" style={s.link}>Terms of use</Link>
      <span aria-hidden="true">·</span>
      <Link to="/privacy" style={s.link}>Privacy policy</Link>
    </nav>
  )
}
