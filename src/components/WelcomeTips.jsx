import { useEffect, useRef, useState } from 'react'
import Icon from './ui/Icon'
import Button from './ui/Button'
import Segmented from './ui/Segmented'
import { detectPlatform, welcomeCards, defaultPhoneTab } from '../lib/welcomeTips'

// Welcome tips: a few cards over Your clubhouse the first time someone signs in
// (Add TripClubhouse to your Home Screen, Got a trip link?, Or start your own, Bring
// your crew). Dots show where you are; Next or a swipe moves on, Skip closes. The
// last card ends with Start a new trip or Done. HomePage decides when to open it
// (lib/welcomeTips.js shouldShowWelcome) and saves that it was seen.

const ICON_SRC = '/apple-touch-icon.png'

// Android Chrome offers its own install prompt; keep it so card 1 can show an
// Install button. The event fires early, so listen from the moment this loads.
let installEvent = null
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e })
}

function currentPlatform() {
  if (typeof window === 'undefined') return 'other'
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
  return detectPlatform(window.navigator.userAgent, { standalone, maxTouchPoints: window.navigator.maxTouchPoints || 0 })
}

function PhoneArt() {
  return (
    <div className="ds-tips-phone" aria-hidden="true">
      <div className="ds-tips-grid">
        <i /><i /><i /><i /><img src={ICON_SRC} alt="" /><i /><i /><i /><i />
      </div>
      <div className="ds-tips-dock"><i /><i /><i /></div>
    </div>
  )
}

function MessagesArt() {
  return (
    <div className="ds-tips-msgs" aria-hidden="true">
      <div className="ds-tips-msgs-time">Today 7:42 PM</div>
      <div className="ds-tips-in">You're in for the trip. Here's the link</div>
      <div className="ds-tips-in ds-tips-link tail">
        <div><div className="ds-tips-link-title">TripClubhouse</div><div className="ds-tips-link-dom">thetripclubhouse.com</div></div>
        <img src={ICON_SRC} alt="" />
      </div>
      <div className="ds-tips-out">I'm in</div>
      <div className="ds-tips-msgbar"><span><Icon name="plus" size={12} /></span><span>iMessage</span></div>
    </div>
  )
}

function TripArt() {
  const days = [['Thu', true], ['Fri', true], ['Sat', false], ['Sun', false]]
  return (
    <div className="ds-tips-trip" aria-hidden="true">
      <div className="ds-tips-trip-h">
        <div className="ds-tips-trip-eb">Your trip</div>
        <div className="ds-tips-trip-t">Pinehurst 2027</div>
        <span className="ds-tips-trip-tag">Commissioner</span>
      </div>
      <div className="ds-tips-strip">
        {days.map(([d, f]) => <div key={d} className="ds-tips-day"><i className={f ? 'f' : ''} />{d}</div>)}
      </div>
      <div className="ds-tips-trip-row">Courses<b>4</b></div>
      <div className="ds-tips-trip-row">Players<b>8 of 12</b></div>
    </div>
  )
}

function CrewArt() {
  return (
    <div className="ds-tips-crew" aria-hidden="true">
      <Icon name="players" size={72} strokeWidth={1.2} />
      <span className="ds-tips-crew-plus"><Icon name="plus" size={26} strokeWidth={1.6} /></span>
    </div>
  )
}

function HomeScreenBody({ platform }) {
  const [tab, setTab] = useState(defaultPhoneTab(platform))
  const [copied, setCopied] = useState(false)
  const [canInstall, setCanInstall] = useState(!!installEvent)

  if (platform === 'ios-inapp') {
    return (
      <>
        <p>On iPhone, only Safari can add TripClubhouse to your Home Screen. Copy the link, open Safari, paste it and sign in there.</p>
        <Button variant="secondary" block icon={copied ? 'check' : 'link'} onClick={async () => {
          try { await navigator.clipboard.writeText(window.location.origin + '/home') } catch { /* ignore */ }
          setCopied(true)
        }}>{copied ? 'Link copied' : 'Copy link'}</Button>
      </>
    )
  }
  return (
    <>
      <p>It opens full screen like an app, and score alerts work.</p>
      <Segmented ariaLabel="Phone" value={tab} onChange={setTab}
        options={[{ id: 'ios', label: 'iPhone' }, { id: 'android', label: 'Android' }]} style={{ margin: '2px 0 6px' }} />
      {tab === 'ios' ? (
        <ol className="ds-tips-steps">
          <li><span>In Safari, tap <span className="ds-tips-inline"><Icon name="share" size={16} /></span> <b>Share</b> (on iOS 26 it's under <span className="ds-tips-inline"><Icon name="dots" size={16} /></span>)</span></li>
          <li><span>Tap <b>Add to Home Screen</b></span></li>
          <li><span>Tap <b>Add</b>, then open it from the new icon</span></li>
        </ol>
      ) : (
        <>
          <ol className="ds-tips-steps">
            <li><span>In Chrome, tap <span className="ds-tips-inline"><Icon name="dots-v" size={16} /></span> at the top right</span></li>
            <li><span>Tap <b>Add to home screen</b> or <b>Install app</b></span></li>
            <li><span>Tap <b>Install</b>, then open it from the new icon</span></li>
          </ol>
          {platform === 'android' && canInstall && (
            <Button variant="secondary" block onClick={async () => {
              const e = installEvent; installEvent = null; setCanInstall(false)
              try { await e?.prompt() } catch { /* dismissed */ }
            }}>Install TripClubhouse</Button>
          )}
        </>
      )}
    </>
  )
}

const CARDS = {
  home: {
    title: 'Add TripClubhouse to your Home Screen',
    art: () => <PhoneArt />,
    body: platform => <HomeScreenBody platform={platform} />,
  },
  join: {
    title: 'Got a trip link?',
    art: () => <MessagesArt />,
    body: () => (<>
      <p>Your commissioner sends one for each trip. Tap it and you're on the roster.</p>
      <p>Lost it? Tap <b>Join a trip</b> on Your clubhouse and paste the link.</p>
    </>),
  },
  start: {
    title: 'Or start your own',
    art: () => <TripArt />,
    body: () => (<>
      <p>Tap <b>Start a new trip</b> and pick the dates, courses and format. You're the commissioner: you set pairings and tee times.</p>
      <p>Then send the trip link to your group.</p>
    </>),
  },
  invite: {
    title: 'Bring your crew',
    art: () => <CrewArt />,
    body: () => (
      <p>TripClubhouse is invite only for now. <b>Invite friends</b> on Your clubhouse sends your personal link, the only way someone new can make an account.</p>
    ),
  },
}

export default function WelcomeTips({ onClose, onStartTrip }) {
  const [platform] = useState(currentPlatform)
  const keys = welcomeCards(platform)
  const [i, setI] = useState(0)
  const last = i === keys.length - 1
  const card = CARDS[keys[i]]
  const nextRef = useRef(null)
  const touch = useRef(null)

  useEffect(() => { nextRef.current?.focus() }, [i])
  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') setI(n => Math.min(n + 1, keys.length - 1))
      if (e.key === 'ArrowLeft') setI(n => Math.max(n - 1, 0))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, keys.length])

  const onTouchStart = e => { touch.current = e.touches[0].clientX }
  const onTouchEnd = e => {
    if (touch.current == null) return
    const dx = e.changedTouches[0].clientX - touch.current
    touch.current = null
    if (dx < -50 && !last) setI(i + 1)
    if (dx > 50 && i > 0) setI(i - 1)
  }

  const dots = (
    <div className="ds-tips-dots" aria-label={`Tip ${i + 1} of ${keys.length}`}>
      {keys.map((k, n) => <span key={k} className={`ds-tips-dot ${n === i ? 'on' : ''}`} />)}
    </div>
  )

  return (
    <div className="ds-tips-scrim" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <div className="ds-tips" role="dialog" aria-modal="true" aria-labelledby="ds-tips-title">
        <div className="ds-tips-top">
          <span className="ds-eyebrow" style={{ margin: 0 }}>Welcome · {i + 1} of {keys.length}</span>
          {!last && <button type="button" className="ds-tips-skip" onClick={onClose}>Skip</button>}
        </div>
        <div className="ds-tips-art">{card.art()}</div>
        <div className="ds-tips-body">
          <h2 id="ds-tips-title" className="ds-tips-title">{card.title}</h2>
          <div className="ds-rule" />
          {card.body(platform)}
        </div>
        {last ? (
          <>
            <div className="ds-tips-actions">
              <Button variant="primary" block onClick={onStartTrip}>Start a new trip</Button>
              <Button variant="secondary" block onClick={onClose} autoFocus>Done</Button>
            </div>
            <div className="ds-tips-foot" style={{ justifyContent: 'center' }}>{dots}</div>
          </>
        ) : (
          <div className="ds-tips-foot">
            {dots}
            <button ref={nextRef} type="button" className="btn btn-primary btn-auto" onClick={() => setI(i + 1)}><span>Next</span></button>
          </div>
        )}
      </div>
    </div>
  )
}
