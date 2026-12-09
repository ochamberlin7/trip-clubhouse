import { useEffect, useRef } from 'react'
import Icon from './Icon'

// Full-screen video over the current page: dark scrim, the video centered at 16:9,
// a close button above it. Plays with sound as soon as it opens (the tap that opened it
// counts as the user's go-ahead). Escape, the close button or a tap on the scrim closes it.
const s = {
  scrim: { position: 'fixed', inset: 0, zIndex: 1000, background: 'var(--scrim)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 },
  frame: { width: 'min(960px, 100%, calc((100vh - 120px) * 16 / 9))', display: 'flex', flexDirection: 'column', gap: 8 },
  bar: { display: 'flex', justifyContent: 'flex-end' },
  close: { display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 34, padding: '6px 4px', background: 'none', border: 'none', color: 'var(--paper)', fontFamily: 'var(--font-sans)', fontSize: 14, fontWeight: 600, cursor: 'pointer' },
  video: { display: 'block', width: '100%', aspectRatio: '16 / 9', background: 'var(--ink)', borderRadius: 'var(--radius)' },
}

export default function VideoDialog({ open, onClose, src, poster, title }) {
  const closeRef = useRef(null)
  const videoRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    videoRef.current?.play().catch(() => {})
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); onClose() }
      // Keep keyboard focus inside the dialog: it holds only the close button and the video.
      if (e.key === 'Tab') {
        const items = [closeRef.current, videoRef.current].filter(Boolean)
        const i = items.indexOf(document.activeElement)
        e.preventDefault()
        items[(i + (e.shiftKey ? items.length - 1 : 1)) % items.length]?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      opener?.focus?.()
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div style={s.scrim} role="dialog" aria-modal="true" aria-label={title} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div style={s.frame}>
        <div style={s.bar}>
          <button ref={closeRef} type="button" style={s.close} onClick={onClose}>
            <Icon name="close" size={20} />
            Close
          </button>
        </div>
        <video ref={videoRef} style={s.video} src={src} poster={poster} controls playsInline preload="metadata">
          {title}
        </video>
      </div>
    </div>
  )
}
