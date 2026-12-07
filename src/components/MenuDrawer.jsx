import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useGroup } from '../context/GroupContext'
import { uniqueChannelName } from '../lib/supabase'
import CourseSearchInput from './CourseSearchInput'
import CourseScanFlow from './CourseScanFlow'
import { roundToReview } from '../lib/scanCourse'
import { getCourseDetails } from '../lib/courseApi'
import { teamPillStyle, teamColor, colorIndexOf, getTeamDisplayName } from '../lib/teamColors'
import { rawCourseHandicapForTee, resolvePlayerTee, tournamentFormatLabel, parseTeeTimeToMinutes, sortRoundsByTee, effectiveAllowance, pairingShots, roundHoleCount, scheduleRoundState, isPracticeRound } from '../lib/scoring'
import { hasBonusGame } from '../lib/bonusGames'
import { stripTeeGender, labelTees } from '../lib/tees'
import { FEATURES } from '../lib/features'
import { formatMoney } from '../lib/purse'
import { MAIN_FORMATS } from '../lib/gameFormats'
import { MEAL_TYPES, mealTypeLabel, displayToTimeInput, timeInputToDisplay } from '../lib/meals'
import { ProfileBadge } from './ProfileAvatar'
import { useAvatarPicker } from './useAvatarPicker'
import { attachAvatars, playerAccountIds } from '../lib/avatar'
import { useAuth } from '../context/AuthContext'
import Icon from './ui/Icon'
import TeeTimeCell from './TeeTimeCell'
import { teeSlotCount } from '../lib/teeTimes'
import { version as APP_VERSION } from '../../package.json'
import { rowUI, SaveLink, Toggle } from './DisclosureRow'
import { HOME_CARD, HOME_CARD_HEADER, HOME_CARD_LABEL } from './homeCardTokens'
import { useResumeRefetch } from '../lib/useResumeRefetch'
import SupportForm from './SupportForm'
import { loadMyTrips, tripListRemoveNotice } from '../lib/myTrips'
import SwipeDeleteRow from './SwipeDeleteRow'
import TripDatesBody from './TripDatesBody'
import TeamCountBody from './TeamCountBody'
import TripGroupBody from './TripGroupBody'
import { StripePage, StripeSection, StripeRow, StripeInviteRow, StripeDanger, TripNameBody } from './StripeRows'
import { removeTripPlayer, rosterChangeBlockReason, isPlaceholderPlayer, PLACEHOLDER_LABEL, leaveTrip, leaveTripBlockReason } from '../lib/roster'
import { transferCommissioner } from '../lib/commissioner'

// Slide-out menu drawer + full-screen secondary pages (CTI Clubhouse model).
// The drawer slides from the right; tapping a menu item hides the drawer and
// slides a secondary page over the screen. The page's back button returns to
// the drawer.

// ── date helpers ──────────────────────────────────────────────────
const WD = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
const WD_FULL = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
const MO = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
function parseDate(iso) { if (!iso) return null; const d = new Date(iso + 'T00:00:00'); return isNaN(d) ? null : d }
function fmtShort(iso) { const d = parseDate(iso); return d ? `${WD[d.getDay()]}, ${MO[d.getMonth()]} ${d.getDate()}` : '' }
// Full weekday for the navy day bars ("Thursday, Sep 24"); uppercased via CSS.
function fmtDayLong(iso) { const d = parseDate(iso); return d ? `${WD_FULL[d.getDay()]}, ${MO[d.getMonth()]} ${d.getDate()}` : '' }
// Every ISO date from start..end inclusive (local), for the full trip schedule.
function daysInRange(start, end) {
  const a = parseDate(start), b = parseDate(end)
  if (!a || !b || a > b) return []
  const out = []
  for (const cur = new Date(a); cur <= b; cur.setDate(cur.getDate() + 1)) {
    out.push(`${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`)
  }
  return out
}
// "Thu, Jun 10 – Sun, Jun 13" (Commissioner Tools dates row).
function fmtDatesShort(a, b) {
  if (!a && !b) return '—'
  if (!b || a === b) return fmtShort(a || b)
  return `${fmtShort(a)} – ${fmtShort(b)}`
}
function fmtLong(iso) { const d = parseDate(iso); return d ? `${WD[d.getDay()]}, ${MO[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : '—' }
function fmtRange(s, e) {
  const a = parseDate(s), b = parseDate(e)
  if (!a && !b) return '—'
  if (a && !b) return `${MO[a.getMonth()]} ${a.getDate()}, ${a.getFullYear()}`
  if (!a && b) return `${MO[b.getMonth()]} ${b.getDate()}, ${b.getFullYear()}`
  return `${MO[a.getMonth()]} ${a.getDate()} – ${MO[b.getMonth()]} ${b.getDate()}, ${b.getFullYear()}`
}

// ── styles ────────────────────────────────────────────────────────
const s = {
  // The Menu screen: a full-width page that sits above the tab content and below the
  // bottom nav, so Menu is a real tab (the nav shows it active) and any other tab
  // closes it. Same 430px column as the rest of the app.
  drawer: { position: 'fixed', top: 0, bottom: 'var(--tab-bar-space)', left: '50%', transform: 'translateX(-50%)', width: '100%', maxWidth: 430, background: 'var(--stone)', zIndex: 210, display: 'flex', flexDirection: 'column', overflowY: 'auto' },
  drawerHeader: { display: 'flex', alignItems: 'center', gap: '14px', padding: '14px 16px', paddingTop: 'max(calc(env(safe-area-inset-top) + 8px), 14px)', background: 'var(--paper)', borderBottom: '1px solid var(--line)', position: 'relative', flexShrink: 0 },
  profileBtn: { display: 'block', flex: 1, minWidth: 0, background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' },
  badgeBtn: { display: 'block', background: 'none', border: 'none', padding: 0, cursor: 'pointer', borderRadius: '50%' },
  photoErr: { display: 'block', fontSize: '11px', color: 'var(--bad)', marginTop: '3px', lineHeight: 1.3 },
  profileBadge: { width: 50, height: 50, fontSize: 17, background: 'var(--primary)', color: '#fff', border: 'none', boxShadow: '0 0 0 2px var(--paper), 0 0 0 4px var(--accent)', fontFamily: 'var(--font-serif)' },
  cameraDot: { position: 'absolute', right: -3, bottom: -3, width: 22, height: 22, padding: 0, borderRadius: '50%', background: 'var(--mist)', border: '2px solid #fff', display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', cursor: 'pointer' },
  profileName: { display: 'block', fontFamily: 'var(--font-serif)', fontSize: '19px', fontWeight: 700, color: 'var(--ink)', lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  profileLink: { display: 'block', fontSize: '12.5px', fontWeight: 500, color: 'var(--slate)', marginTop: '3px' },
  closeBtn: { position: 'absolute', top: 'max(env(safe-area-inset-top), 12px)', right: '12px', width: '32px', height: '32px', borderRadius: '50%', background: 'none', border: 'none', color: 'var(--mist)', fontSize: '17px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  nav: { flex: 1, padding: '14px 14px 20px', display: 'flex', flexDirection: 'column', gap: 12 },
  group: { background: 'var(--paper)', border: '1px solid var(--line)', borderRadius: 'var(--card-radius)', overflow: 'hidden' },
  groupLabel: { display: 'flex', alignItems: 'center', gap: 10, fontSize: 10.5, fontWeight: 600, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--primary)', margin: '4px 0 -4px' },
  groupRule: { flex: 1, height: 1, background: 'var(--line)' },
  item: { display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 14px', cursor: 'pointer', borderTop: '1px solid var(--line-soft)', background: 'var(--paper)', width: '100%', borderBottom: 'none', borderLeft: 'none', borderRight: 'none', textAlign: 'left', fontFamily: 'inherit' },
  clubTile: { width: '32px', height: '32px', borderRadius: 'var(--radius)', background: 'var(--primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxSizing: 'border-box' },
  drawerFooter: { padding: '4px 18px 18px', textAlign: 'center', color: 'var(--slate)', flexShrink: 0 },
  footerRule: { width: '34px', height: '2px', background: 'var(--accent)', margin: '0 auto 10px' },
  footerBrand: { fontFamily: 'var(--font-serif)', fontSize: '15px', fontWeight: 700, color: 'var(--primary)' },
  footerLinks: { display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: '6px', fontSize: '12px', marginTop: '4px' },
  footerLink: { background: 'none', border: 'none', padding: '4px 0', color: 'var(--slate)', fontSize: '12px', fontFamily: 'inherit', cursor: 'pointer' },
  iconBox: { width: '32px', height: '32px', borderRadius: 'var(--radius)', background: 'var(--paper-2)', border: '1px solid var(--line)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  itemLabel: { fontSize: '15px', fontWeight: 600, color: 'var(--ink)', display: 'block' },
  itemSub: { fontSize: '12px', color: 'var(--slate)', marginTop: '1px', display: 'block' },

  // z above the persistent bottom chrome (tab-bar 100, live banner 200, feedback
  // FAB 201) so a secondary page fully covers the scorecard — no leftover shows.
  // Constrained to the same 430px column the main tabs use (#root max-width: 430),
  // centered on desktop. On mobile the viewport is ≤430 so width:100% wins and it
  // renders full-bleed exactly as before — desktop-only change.
  // Secondary pages sit above the tab content and below the bottom nav (z 220), ending at
  // the nav's top edge, so Score / Home / Standings stay one tap away from inside them.
  page: { position: 'fixed', top: 0, bottom: 'var(--tab-bar-space)', left: '50%', transform: 'translateX(-50%)', width: '100%', maxWidth: 430, zIndex: 212, background: 'var(--stone)', overflowY: 'auto', display: 'flex', flexDirection: 'column' },
  pageHeader: { position: 'sticky', top: 0, zIndex: 10, background: 'var(--paper)', padding: '12px 16px 12px', paddingTop: 'max(env(safe-area-inset-top), 12px)', borderBottom: '1px solid var(--line)', display: 'flex', alignItems: 'flex-start', gap: '12px' },
  backBtn: { width: 34, height: 34, background: 'var(--paper)', border: '1px solid var(--line)', borderRadius: 'var(--radius)', cursor: 'pointer', color: 'var(--primary)', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  pageContext: { fontSize: '10.5px', textTransform: 'uppercase', letterSpacing: '.14em', color: 'var(--slate)', fontWeight: 600 },
  pageTitle: { fontFamily: 'var(--font-serif)', fontSize: '22px', fontWeight: 700, color: 'var(--primary)', marginTop: '3px', lineHeight: 1.15 },
  pageRule: { width: 34, height: 2, background: 'var(--accent)', marginTop: 9 },
  // paddingBottom clears the floating feedback pill (z-index 201) which renders
  // above these secondary pages — same shared clearance as .dashboard-content.
  pageBody: { padding: '16px', paddingBottom: 'var(--content-bottom-clearance)' },

  card: { background: 'var(--paper)', border: '1px solid var(--line)', borderRadius: 'var(--card-radius)', overflow: 'hidden', marginBottom: '12px' },
  cardHeader: { background: 'var(--paper)', borderBottom: '1px solid var(--line-soft)', padding: '9px 14px', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.14em', color: 'var(--primary)' },
  cardBody: { padding: '14px' },
  row: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 0', borderBottom: '1px solid var(--paper-2)' },
  rowLabel: { fontSize: '13px', color: 'var(--slate)' },
  rowValue: { fontSize: '13px', fontWeight: 600, color: 'var(--ink)' },
  muted: { fontSize: '13px', color: 'var(--slate)', fontStyle: 'italic' },
  note: { fontSize: '12px', color: 'var(--slate)', fontStyle: 'italic', textAlign: 'center', padding: '4px 0 8px' },

  badge: { fontSize: '10.5px', padding: '3px 8px', borderRadius: 'var(--radius-sm)', fontWeight: 600, letterSpacing: '.1em', textTransform: 'uppercase', display: 'inline-block' },
  badgeTour: { background: 'var(--accent-tint)', color: 'var(--accent-ink)', border: '1px solid transparent' },
  badgePrac: { background: 'var(--paper-2)', color: 'var(--slate)', border: '1px solid var(--line)' },

  dot: { width: '6px', height: '6px', borderRadius: '50%', background: 'var(--primary)', flexShrink: 0, marginTop: '7px' },
  ruleRow: { display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '8px 0', borderBottom: '1px solid var(--paper-2)', fontSize: '13px', lineHeight: 1.5, color: 'var(--ink)' },

  toggleRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', cursor: 'pointer', borderBottom: '1px solid var(--paper-2)', background: '#fff', width: '100%', border: 'none', fontFamily: 'inherit', textAlign: 'left' },
  stepRow: { display: 'flex', gap: '12px', alignItems: 'center', padding: '12px 14px', borderBottom: '1px solid var(--paper-2)' },
  stepNum: { width: '22px', height: '22px', borderRadius: '50%', background: 'var(--primary)', color: '#fff', fontSize: '11px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  stepText: { fontSize: '13px', color: 'var(--ink)', lineHeight: 1.4 },
  introText: { fontSize: '13px', color: 'var(--ink-2)', lineHeight: 1.5, paddingBottom: '10px' },
  editCourseBtn: { marginTop: '8px', background: '#fff', border: '1px solid var(--line)', color: 'var(--primary)', fontSize: '12px', fontWeight: 700, borderRadius: '6px', padding: '5px 12px', cursor: 'pointer', fontFamily: 'inherit' },

  modalOverlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 400, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  modalSheet: { background: 'var(--paper)', borderRadius: 'var(--radius)', padding: '22px', width: 'calc(100% - 40px)', maxWidth: '480px', maxHeight: '80vh', overflowY: 'auto', boxShadow: 'var(--shadow-pop)' },
  modalTitle: { fontFamily: 'var(--font-serif)', fontSize: '19px', fontWeight: 700, color: 'var(--primary)', marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  modalClose: { width: '30px', height: '30px', borderRadius: 'var(--radius)', background: 'var(--paper)', border: '1px solid var(--line)', color: 'var(--primary)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, padding: 0 },
}

const MENU_ITEMS = [
  { id: 'players', label: 'Players and teams', sub: 'Roster, teams, handicaps', iconName: 'players' },
  { id: 'courses', label: 'Schedule and courses', sub: 'Days, rounds, lodging, meals', iconName: 'schedule' },
  { id: 'flights', label: 'Flights', sub: 'Arrivals and departures', iconName: 'plane' },
  { id: 'rules', label: 'Rules', sub: 'Format, allowance, local rules', iconName: 'book' },
  { id: 'archives', label: 'Archives', sub: 'Past trips and records', iconName: 'archive' },
  { id: 'support', label: 'Support', sub: 'Report a problem or suggest a change', iconName: 'chat' },
]

// Commissioner-only item, rendered at the top of the drawer when isCommissioner.
// App Info is not a menu row — it lives in the drawer's footer links
// ("App info · Install guide"), which open the same 'app-info' page.

const COMMISSIONER_ITEM = { id: 'commissioner', label: 'Commissioner tools', sub: 'Dates, teams, allowance, invites, purse', iconName: 'sliders' }

// ── small building blocks ─────────────────────────────────────────
function Chevron({ open }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--slate)" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round"
      style={{ transition: 'transform 0.2s', transform: open ? 'rotate(90deg)' : 'none' }}>
      <polyline points="9 18 15 12 9 6" />
    </svg>
  )
}

// Plain right chevron at the end of a drawer row.
function RowChevron() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--mist)" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: 'auto', flexShrink: 0 }} aria-hidden="true">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  )
}

// Section card — routed through the shared HOME_CARD shell (20px radius, soft
// shadow, navy header bar with a white bold uppercase label). Used by Rules,
// App Info, and the Schedule/Courses empty state.
function Card({ title, children }) {
  return (
    <div style={HOME_CARD}>
      <div style={HOME_CARD_HEADER}><span style={HOME_CARD_LABEL}>{title}</span></div>
      <div style={s.cardBody}>{children}</div>
    </div>
  )
}

// The pre-redesign card shell, kept ONLY for Archives (on hold) so it's visually
// unchanged while the shared Card adopts the new system.
function LegacyCard({ title, children }) {
  return (
    <div style={s.card}>
      <div style={s.cardHeader}>{title}</div>
      <div style={s.cardBody}>{children}</div>
    </div>
  )
}

function InfoRow({ label, value, last }) {
  return (
    <div style={{ ...s.row, ...(last ? { borderBottom: 'none' } : null) }}>
      <span style={s.rowLabel}>{label}</span>
      <span style={s.rowValue}>{value}</span>
    </div>
  )
}

function RuleList({ rules }) {
  return rules.map((r, i) => (
    <div key={i} style={{ ...s.ruleRow, ...(i === rules.length - 1 ? { borderBottom: 'none' } : null) }}>
      <span style={s.dot} /><span>{r}</span>
    </div>
  ))
}

function Expandable({ title, sub, steps }) {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <button style={s.toggleRow} onClick={() => setOpen(o => !o)}>
        <div>
          <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)' }}>{title}</div>
          <div style={{ fontSize: '11px', color: 'var(--slate)', marginTop: '1px' }}>{sub}</div>
        </div>
        <Chevron open={open} />
      </button>
      {open && (
        <div>
          {steps.map((step, i) => (
            <div key={i} style={{ ...s.stepRow, ...(i === steps.length - 1 ? { borderBottom: 'none' } : null) }}>
              <span style={s.stepNum}>{i + 1}</span>
              <span style={s.stepText}>{step}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── secondary pages ───────────────────────────────────────────────
function SecondaryPage({ context, title, onBack, children }) {
  return (
    <div style={s.page}>
      <div style={s.pageHeader}>
        <button style={s.backBtn} onClick={onBack} aria-label="Back"><Icon name="left" size={18} /></button>
        <div style={{ minWidth: 0 }}>
          <div style={s.pageContext}>{context}</div>
          <div style={s.pageTitle}>{title}</div>
          <div style={s.pageRule} />
        </div>
      </div>
      <div style={s.pageBody}>{children}</div>
    </div>
  )
}

function initials(name) {
  return (name || '?').trim().split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 2) || '?'
}

// Player card circle: their profile photo if they've added one, else initials.
function PlayerAvatar({ player }) {
  const [failedUrl, setFailedUrl] = useState(null)
  const url = player.avatar_url
  if (url && failedUrl !== url) {
    return (
      <div style={{ ...pc.avatar, overflow: 'hidden', background: 'var(--primary-tint)' }}>
        <img src={url} alt="" onError={() => setFailedUrl(url)} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      </div>
    )
  }
  return <div style={pc.avatar}>{playerInitials(player)}</div>
}

function playerInitials(p) {
  const fl = `${(p.first_name || '')[0] || ''}${(p.last_name || '')[0] || ''}`.toUpperCase()
  return fl || initials(p.name)
}

// Normalize any phone input to (XXX) XXX-XXXX. Falls back to the trimmed input
// if it isn't a recognizable 10-digit (or 1+10) US number.
function formatPhone(raw) {
  const trimmed = (raw || '').trim()
  let d = trimmed.replace(/\D/g, '')
  if (d.length === 11 && d[0] === '1') d = d.slice(1)
  if (d.length === 10) return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`
  return trimmed
}

const pc = {
  // Entity card — HOME_CARD shell (20px radius + soft shadow, no border) but keeps
  // its padded, headerless layout (avatar + name), no navy bar. overflow:visible so
  // the inline team-pill / edit fields never clip.
  card: { ...HOME_CARD, overflow: 'visible', padding: 14, marginBottom: 12 },
  // Top-aligned 3-column header: avatar · name + role meta · team pill over pencil.
  // The name gets its own flexing column so it never fights the pill.
  header: { display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 10 },
  avatar: { width: 40, height: 40, borderRadius: '50%', background: 'var(--primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, flexShrink: 0 },
  headerMain: { flex: 1, minWidth: 0, paddingTop: 1 },
  name: { fontSize: 16, fontWeight: 700, color: 'var(--ink)', lineHeight: 1.25, overflowWrap: 'anywhere' },
  // Role/status line under the name: plain coloured text, no pills. Joined (green),
  // Commissioner (red), Captain (amber) — same subtle 11px/600 treatment.
  metaRow: { display: 'flex', alignItems: 'center', gap: 10, marginTop: 3, flexWrap: 'wrap' },
  joined: { color: 'var(--ok)', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600 },
  joinedDot: { width: 6, height: 6, borderRadius: '50%', background: 'var(--ok)', display: 'inline-block' },
  commish: { color: 'var(--bad)', fontSize: 11, fontWeight: 600 },
  captainTag: { color: 'var(--accent-ink)', fontSize: 11, fontWeight: 600 },
  headerRight: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 },
  teamPill: { fontSize: 10.5, fontWeight: 600, letterSpacing: '.08em', textTransform: 'uppercase', padding: '3px 8px', borderRadius: 'var(--radius-sm)', flexShrink: 0, whiteSpace: 'nowrap', maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis' },
  pencil: { background: 'none', border: 'none', cursor: 'pointer', padding: 2, color: 'var(--slate)', flexShrink: 0, display: 'flex', alignItems: 'center' },
  detailRow: { display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0', borderBottom: '1px solid var(--paper-2)', fontSize: 13, color: 'var(--ink-2)' },
  detailLabel: { fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.8px', color: 'var(--slate)', minWidth: 72 },
  muted: { color: 'var(--slate)' },
  editInput: { background: 'var(--paper-2)', border: '1px solid var(--line)', borderRadius: 8, padding: '8px 10px', fontSize: 14, width: '100%', fontFamily: 'inherit', color: 'var(--ink)' },
  editLabel: { display: 'block', fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--slate)', marginBottom: 4 },
  editField: { display: 'block', flex: 1, minWidth: 0 },
  saveBtn: { background: 'var(--primary)', color: '#fff', border: 'none', borderRadius: 6, padding: '8px 20px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' },
}

function PencilIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  )
}

// Small white check for the subtle Captain toggle in the edit panel.
function CheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  )
}

function PlayerCard({ player, teams, isCommissioner, currentUserId, commissioner, editing, onStartEdit, onCloseEdit, onSaved, groupId, rosterLocked }) {
  // Who can edit what:
  //   • Commissioner → first name, last name, email, phone, handicap, team.
  //   • The player, on their OWN card only → email + phone.
  //   • Everyone else → view only.
  const isOwnCard = !!currentUserId && (player.user_id === currentUserId || player.claimed_user_id === currentUserId)
  const canEdit = isCommissioner || isOwnCard
  const initialForm = () => ({
    first_name: player.first_name || '', last_name: player.last_name || '',
    email: player.email || '',
    handicap_index: player.handicap_index ?? '', team_id: player.team_id || '', phone: player.phone || '',
    is_captain: !!player.is_captain,
  })
  const [form, setForm] = useState(initialForm)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [confirmTransfer, setConfirmTransfer] = useState(false)
  // "Make commissioner" hands the job for THIS trip to another player (you lose it).
  // Shown on every other player's card; only someone who has joined with an
  // account can take it, so it's greyed out for players who haven't joined yet.
  const accountId = player.claimed_user_id || player.user_id || null
  const canOfferCommissioner = isCommissioner && !isOwnCard && !isPlaceholderPlayer(player) && !commissioner
  const [confirmRemove, setConfirmRemove] = useState(false)
  const isOpenSpot = isPlaceholderPlayer(player)
  // Commissioner-only, before the trip starts, never on their own card or an empty spot.
  const canRemove = isCommissioner && !isOpenSpot && !rosterChangeBlockReason({ player: { is_commissioner: commissioner }, rosterLocked })

  // Reset the form to the player's values each time edit mode opens.
  useEffect(() => {
    if (editing) setForm(initialForm())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, player])

  // Colour the team pill by the team's stable index (1 navy, 2 teal, …), never by name.
  const team = teams.find(t => t.id === player.team_id) || null
  const teamPillColor = teamPillStyle(colorIndexOf(team))

  async function save() {
    setSaving(true)
    // Commissioners may write all fields; a player editing their own card may only
    // change email + phone (name / handicap / team stay commissioner-controlled).
    const payload = isCommissioner
      ? {
          first_name: form.first_name.trim() || null,
          last_name: form.last_name.trim() || null,
          email: form.email.trim() || null,
          handicap_index: form.handicap_index === '' ? null : Number(form.handicap_index),
          team_id: form.team_id || null,
          phone: form.phone.trim() ? formatPhone(form.phone) : null,
          is_captain: !!form.is_captain,
        }
      : {
          email: form.email.trim() || null,
          phone: form.phone.trim() ? formatPhone(form.phone) : null,
        }
    const { error } = await supabase.from('trip_players').update(payload).eq('id', player.id)
    // Enforce one captain per team: when this player becomes their team's captain,
    // clear the flag on teammates (team_id is a trip-unique uuid, so no trip filter
    // is needed). Best-effort — a failure here doesn't block the primary save.
    if (!error && isCommissioner && form.is_captain && form.team_id) {
      await supabase.from('trip_players').update({ is_captain: false })
        .eq('team_id', form.team_id).neq('id', player.id)
    }
    setSaving(false)
    setSaveError(error ? 'Couldn\'t save. Try again.' : '')
    // Filling an empty spot → the Players page pops up the invite link for them.
    const filledSpot = isOpenSpot && isCommissioner && !!payload.first_name
    if (!error) onSaved(filledSpot ? { invite: [payload.first_name, payload.last_name].filter(Boolean).join(' ') } : undefined)
  }

  return (
    <div style={pc.card}>
      {/* Header: avatar · name + role meta line · team pill over pencil */}
      <div style={pc.header}>
        <PlayerAvatar player={player} />
        <div style={pc.headerMain}>
          <div style={{ ...pc.name, ...(isOpenSpot ? { color: 'var(--slate)', fontStyle: 'italic' } : null) }}>{isOpenSpot ? PLACEHOLDER_LABEL : player.name}</div>
          {(player.is_claimed || commissioner || player.is_captain) && (
            <div style={pc.metaRow}>
              {player.is_claimed && <span style={pc.joined}><span style={pc.joinedDot} />Joined</span>}
              {commissioner && <span style={pc.commish}>Commissioner</span>}
              {player.is_captain && <span style={pc.captainTag}>Captain</span>}
            </div>
          )}
        </div>
        <div style={pc.headerRight}>
          {team && <span style={{ ...pc.teamPill, ...teamPillColor }}>{getTeamDisplayName(team)}</span>}
          {canEdit && !editing && (
            <button style={pc.pencil} onClick={onStartEdit} aria-label="Edit player"><PencilIcon /></button>
          )}
        </div>
      </div>

      {/* View-mode details */}
      {!editing && (
        <div>
          <div style={pc.detailRow}>
            <span style={pc.detailLabel}>Email</span>
            {player.email
              ? <a href={`mailto:${player.email}`} style={{ color: 'var(--primary)', textDecoration: 'none', fontSize: 12 }}>{player.email}</a>
              : <span style={pc.muted}>—</span>}
          </div>
          <div style={pc.detailRow}>
            <span style={pc.detailLabel}>Phone</span>
            {player.phone
              ? <a href={`tel:${player.phone}`} style={{ color: 'var(--ink-2)', textDecoration: 'none' }}>{formatPhone(player.phone)}</a>
              : <span style={pc.muted}>—</span>}
          </div>
          <div style={{ ...pc.detailRow, ...(isCommissioner ? null : { borderBottom: 'none' }) }}>
            <span style={pc.detailLabel}>Handicap</span>
            {player.handicap_index != null
              ? <span style={{ color: 'var(--ink)', fontWeight: 600 }}>{player.handicap_index}</span>
              : <span style={{ color: 'var(--primary)', fontWeight: 700 }}>TBD</span>}
          </div>
          {isCommissioner && (
            <div style={{ ...pc.detailRow, borderBottom: 'none', cursor: 'pointer' }} onClick={onStartEdit}>
              <span style={pc.detailLabel}>Team</span>
              <span>{team ? getTeamDisplayName(team) : 'Unassigned'}</span>
            </div>
          )}
        </div>
      )}
      {confirmTransfer && (
        <TransferCommissionerModal
          player={player}
          toUserId={accountId}
          fromUserId={currentUserId}
          onClose={() => setConfirmTransfer(false)}
        />
      )}
      {confirmRemove && (
        <RemovePlayerModal
          player={{ ...player, is_commissioner: commissioner }}
          groupId={groupId}
          rosterLocked={rosterLocked}
          onClose={() => setConfirmRemove(false)}
          onRemoved={() => { setConfirmRemove(false); onSaved() }}
        />
      )}

      {/* Edit panel */}
      {editing && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {/* Name / handicap / team are commissioner-only. */}
          {isCommissioner && (
            <div style={{ display: 'flex', gap: 8 }}>
              <label style={pc.editField}>
                <span style={pc.editLabel}>First Name</span>
                <input style={pc.editInput} placeholder="First name" value={form.first_name} onChange={e => setForm({ ...form, first_name: e.target.value })} />
              </label>
              <label style={pc.editField}>
                <span style={pc.editLabel}>Last Name</span>
                <input style={pc.editInput} placeholder="Last name" value={form.last_name} onChange={e => setForm({ ...form, last_name: e.target.value })} />
              </label>
            </div>
          )}
          {isCommissioner && (
            <div style={{ display: 'flex', gap: 8 }}>
              <label style={pc.editField}>
                <span style={pc.editLabel}>Handicap Index</span>
                <input style={pc.editInput} type="number" step="0.1" min="0" max="54" placeholder="e.g. 14.2" value={form.handicap_index} onChange={e => setForm({ ...form, handicap_index: e.target.value })} />
              </label>
              <label style={pc.editField}>
                <span style={pc.editLabel}>Team</span>
                <select style={pc.editInput} value={form.team_id} onChange={e => setForm({ ...form, team_id: e.target.value })}>
                  <option value="">Unassigned</option>
                  {teams.map(t => <option key={t.id} value={t.id}>{getTeamDisplayName(t)}</option>)}
                </select>
              </label>
            </div>
          )}
          <label style={{ display: 'block' }}>
            <span style={pc.editLabel}>Phone</span>
            <input style={pc.editInput} placeholder="(555) 000-0000" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
          </label>
          <label style={{ display: 'block' }}>
            <span style={pc.editLabel}>Email</span>
            <input style={pc.editInput} type="email" placeholder="Email (optional)" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
          </label>
          {/* Captain and Make commissioner sit under Email (Owen 2026-11-05). */}
          {/* Subtle Captain checkmark (the global input rule would balloon a native
              checkbox to a full-width bar, so the box is a custom span). Captain
              reads the player's existing team — no team picker needed. */}
          {isCommissioner && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', width: 'fit-content', padding: '2px 0' }}>
              <input type="checkbox" checked={!!form.is_captain} onChange={e => setForm({ ...form, is_captain: e.target.checked })} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
              <span style={{ width: 18, height: 18, flexShrink: 0, borderRadius: 4, border: `1.5px solid ${form.is_captain ? 'var(--primary)' : 'var(--mist)'}`, background: form.is_captain ? 'var(--primary)' : '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' }}>
                {form.is_captain && <CheckIcon />}
              </span>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>Team Captain</span>
              {!form.team_id && form.is_captain && (
                <span style={{ fontSize: 11, color: 'var(--bad)' }}>Assign a team to show in the summary</span>
              )}
            </label>
          )}
          {/* Make commissioner: ticking opens the hand-over pop-up (same custom box as Captain). */}
          {canOfferCommissioner && (
            <div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: accountId ? 'pointer' : 'default', width: 'fit-content', padding: '2px 0', opacity: accountId ? 1 : 0.5 }}>
                <input type="checkbox" checked={confirmTransfer} disabled={!accountId} onChange={e => e.target.checked && setConfirmTransfer(true)} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
                <span style={{ width: 18, height: 18, flexShrink: 0, borderRadius: 4, border: `1.5px solid ${confirmTransfer ? 'var(--primary)' : 'var(--mist)'}`, background: confirmTransfer ? 'var(--primary)' : '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' }}>
                  {confirmTransfer && <CheckIcon />}
                </span>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>Make commissioner</span>
              </label>
              {!accountId && <div style={{ fontSize: 11, color: 'var(--slate)', marginTop: 2 }}>Available once {player.first_name || 'they'} {player.first_name ? 'joins' : 'join'} the trip.</div>}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10 }}>
            <button onClick={save} disabled={saving} style={{ background: 'var(--primary)', color: '#fff', border: 'none', borderRadius: 6, padding: '8px 20px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>{saving ? 'Saving…' : 'Save'}</button>
            <button onClick={onCloseEdit} style={{ background: 'transparent', border: 'none', color: 'var(--slate)', fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>Cancel</button>
            {saveError && <span role="alert" style={{ fontSize: 12, color: 'var(--bad)' }}>{saveError}</span>}
            {/* Remove lives in edit mode only, bottom-right of the panel. */}
            {canRemove && (
              <button onClick={() => setConfirmRemove(true)} disabled={saving} style={{ marginLeft: 'auto', background: 'transparent', border: 'none', padding: 0, color: 'var(--bad)', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>Remove player</button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}


// Centered "are you sure" pop-up for removing a player. Portaled to <body> so it
// sits above the drawer. The write goes through src/lib/roster.js.
// "Make commissioner" pop-up: hands this trip's commissioner job to the player.
// On success the page reloads so every screen drops your commissioner tools.
function TransferCommissionerModal({ player, toUserId, fromUserId, onClose }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  async function confirm() {
    setBusy(true); setErr(null)
    const { error } = await transferCommissioner(supabase, { tripId: player.trip_id, toUserId, fromUserId })
    if (error) { setBusy(false); setErr(error.message || 'Something went wrong.'); return }
    window.location.reload()
  }
  return createPortal(
    <div style={{ ...s.modalOverlay, zIndex: 1000 }} onClick={() => !busy && onClose()}>
      <div style={{ ...s.modalSheet, maxWidth: 360, textAlign: 'center' }} onClick={e => e.stopPropagation()} role="dialog" aria-modal="true">
        <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--ink)', marginBottom: 8 }}>Make {player.name} commissioner?</div>
        <div style={{ fontSize: 14, color: 'var(--ink-2)', lineHeight: 1.45 }}>
          You are about to transfer commissioner duties for this trip to {player.name}. You will lose all commissioner authority for this trip. Are you sure?
        </div>
        {err && <div style={{ marginTop: 10, fontSize: 12, color: 'var(--bad)' }}>{err}</div>}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 20 }}>
          <button onClick={onClose} disabled={busy} style={{ background: 'var(--paper-2)', color: 'var(--ink-2)', border: 'none', borderRadius: 6, padding: '10px 20px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>Cancel</button>
          <button onClick={confirm} disabled={busy} style={{ background: 'var(--primary)', color: '#fff', border: 'none', borderRadius: 6, padding: '10px 20px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>{busy ? 'Transferring…' : 'Yes, transfer'}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function RemovePlayerModal({ player, groupId, rosterLocked, onClose, onRemoved }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  async function confirm() {
    setBusy(true); setErr(null)
    const { error } = await removeTripPlayer(supabase, { player, groupId, rosterLocked })
    setBusy(false)
    if (error) setErr(error.message || 'Something went wrong.')
    else onRemoved()
  }
  return createPortal(
    <div style={{ ...s.modalOverlay, zIndex: 1000 }} onClick={() => !busy && onClose()}>
      <div style={{ ...s.modalSheet, maxWidth: 360, textAlign: 'center' }} onClick={e => e.stopPropagation()} role="dialog" aria-modal="true">
        <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--ink)', marginBottom: 8 }}>Remove {player.name}?</div>
        <div style={{ fontSize: 14, color: 'var(--ink-2)', lineHeight: 1.45 }}>
          Are you sure? This cannot be undone. Their spot stays in the pairings, empty and unassigned to a team, so you can add a new player.
        </div>
        {err && <div style={{ marginTop: 10, fontSize: 12, color: 'var(--bad)' }}>{err}</div>}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 20 }}>
          <button onClick={onClose} disabled={busy} style={{ background: 'var(--paper-2)', color: 'var(--ink-2)', border: 'none', borderRadius: 6, padding: '10px 20px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>Cancel</button>
          <button onClick={confirm} disabled={busy} style={{ background: 'var(--bad)', color: '#fff', border: 'none', borderRadius: 6, padding: '10px 20px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>{busy ? 'Removing…' : 'Remove'}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

// Quick-glance roster: a 2-column wrapping grid of team cards, each listing its
// players + handicaps. Colours come from the SAME palette as the scorecard
// pairing headers (teamColor/colorIndexOf) so a team looks identical everywhere.
// The team's captain (is_captain) sorts first with a "C" tag; the rest follow
// alphabetically. Empty teams are skipped; an odd final team spans full width.
function TeamRosterSummary({ players, teams }) {
  const byFirstName = (a, b) => (a.first_name || a.name || '').localeCompare(b.first_name || b.name || '')
  // Captain(s) first, then alphabetical. Multiple captains on one team (shouldn't
  // happen — the edit form clears teammates) sort alphabetically among themselves.
  const byCaptainThenName = (a, b) =>
    (a.is_captain ? 0 : 1) - (b.is_captain ? 0 : 1) || byFirstName(a, b)
  const withPlayers = (teams || [])
    .map(t => ({ team: t, roster: players.filter(p => p.team_id === t.id).sort(byCaptainThenName) }))
    .filter(g => g.roster.length > 0)
  if (withPlayers.length === 0) return null
  const oddLast = withPlayers.length % 2 === 1
  return (
    <div style={trs.grid}>
      {withPlayers.map(({ team, roster }, i) => {
        const solid = teamColor(colorIndexOf(team)).solid
        const isLoneLast = oddLast && i === withPlayers.length - 1
        return (
          <div key={team.id} style={{ ...trs.card, ...(isLoneLast ? trs.span : null) }}>
            <div style={{ ...trs.band, background: solid }}>
              <div style={trs.teamName}>{getTeamDisplayName(team)}</div>
            </div>
            {roster.map((p, j) => (
              <div key={p.id} style={{ ...trs.row, ...(j === roster.length - 1 ? trs.rowLast : null) }}>
                <span style={trs.nameWrap}>
                  <span style={{ ...trs.name, fontWeight: p.is_captain ? 700 : 600 }}>{p.name}</span>
                  {p.is_captain && <span style={trs.capTag}>C</span>}
                </span>
                <span style={{ ...trs.hcp, color: solid }}>{p.handicap_index != null ? p.handicap_index : 'TBD'}</span>
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}

const trs = {
  grid: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14, marginBottom: 16 },
  // HOME_CARD shell; keeps the team-COLOURED header band (set inline per team).
  card: { ...HOME_CARD, marginBottom: 0, alignSelf: 'start' },
  span: { gridColumn: '1 / -1' },
  band: { padding: '7px 10px' },
  teamName: { fontSize: 13, fontWeight: 700, color: '#fff', lineHeight: 1.2 },
  row: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '6px 10px', borderBottom: '1px solid var(--line-soft)' },
  rowLast: { borderBottom: 'none' },
  nameWrap: { display: 'flex', alignItems: 'center', minWidth: 0, flex: 1 },
  name: { fontSize: 12, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  capTag: { flexShrink: 0, marginLeft: 6, background: 'var(--accent-ink)', color: '#fff', fontSize: 9, fontWeight: 700, lineHeight: 1.4, padding: '1px 5px', borderRadius: 3 },
  hcp: { fontSize: 11, fontWeight: 700, flexShrink: 0 },
}

function PlayersPage({ data, isCommissioner, currentUserId, onReload, groupId, rosterLocked, inviteToken }) {
  const [editingId, setEditingId] = useState(null)
  const [invitee, setInvitee] = useState(null) // name of the player just added to an empty spot
  const inviteModal = invitee && <InviteNewPlayerModal name={invitee} inviteToken={inviteToken} onClose={() => setInvitee(null)} />
  if (!data) return <><div style={s.muted}>Loading…</div>{inviteModal}</>
  const { players, teams } = data

  // Empty spots first (so the commissioner sees what to fill), then the commissioner,
  // then everyone else alphabetically by first name.
  const byFirstName = (a, b) => (a.first_name || a.name || '').localeCompare(b.first_name || b.name || '')
  const openSpots = players.filter(isPlaceholderPlayer)
  const commissioner = players.find(p => p.is_commissioner)
  const rest = players.filter(p => p !== commissioner && !isPlaceholderPlayer(p)).sort(byFirstName)

  const renderCard = p => (
    <PlayerCard
      key={p.id}
      player={p}
      teams={teams}
      isCommissioner={isCommissioner}
      currentUserId={currentUserId}
      commissioner={p.is_commissioner}
      editing={editingId === p.id}
      onStartEdit={() => setEditingId(p.id)}        // only one open at a time
      onCloseEdit={() => setEditingId(null)}
      onSaved={info => { setEditingId(null); if (info?.invite) setInvitee(info.invite); onReload() }}
      groupId={groupId}
      rosterLocked={rosterLocked}
    />
  )

  return (
    <>
      <TeamRosterSummary players={players} teams={teams} />
      {openSpots.map(renderCard)}
      {commissioner && renderCard(commissioner)}
      {rest.map(renderCard)}
      {inviteModal}
    </>
  )
}

// Pops up right after the commissioner fills an empty spot: the trip invite link
// to send the new player. Their sign-in matches them to the spot by email/phone/name.
function InviteNewPlayerModal({ name, inviteToken, onClose }) {
  const [copied, setCopied] = useState(false)
  const url = inviteUrl(inviteToken)
  const firstName = (name || '').split(' ')[0] || 'them'
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  async function copy() {
    try { await navigator.clipboard.writeText(url) } catch { /* ignore */ }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  async function share() {
    try { await navigator.share({ title: 'Join the trip', text: `${firstName}, join our golf trip on Trip Clubhouse:`, url }) } catch { /* cancelled */ }
  }
  const btn = { flex: 1, border: 'none', borderRadius: 8, padding: '12px 16px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }
  return createPortal(
    <div style={{ ...s.modalOverlay, zIndex: 1000 }} onClick={onClose}>
      <div style={{ ...s.modalSheet, maxWidth: 360, padding: 22 }} onClick={e => e.stopPropagation()} role="dialog" aria-modal="true">
        <div style={{ ...s.modalTitle, marginBottom: 6 }}>
          <span>Invite {name}</span>
          <button style={s.modalClose} onClick={onClose} aria-label="Close"><Icon name="close" size={14} /></button>
        </div>
        <div style={{ fontSize: 13.5, color: 'var(--slate)', lineHeight: 1.45 }}>
          Send {firstName} this link. When they sign in, they're added to the trip automatically.
        </div>

        {/* One-row link, cut off with an ellipsis; tapping it copies too. */}
        <button onClick={copy} aria-label="Copy invite link"
          style={{ marginTop: 16, width: '100%', display: 'flex', alignItems: 'center', gap: 8, background: 'var(--paper-2)', border: '1px solid var(--line)', borderRadius: 8, padding: '10px 12px', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--slate)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
          </svg>
          <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: 'var(--ink-2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {url.replace(/^https?:\/\//, '')}
          </span>
        </button>

        <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
          {canShare && (
            <button onClick={share} style={{ ...btn, background: 'var(--paper-2)', color: 'var(--primary)' }}>Share</button>
          )}
          <button onClick={copy} style={{ ...btn, background: copied ? 'var(--ok)' : 'var(--primary)', color: '#fff' }}>
            {copied ? 'Copied' : 'Copy link'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

// Normalise GolfCourseAPI course detail → [{name,slope,rating,par,gender}]
// (men's + women's). Gender is retained so labelTees can add a minimal (W)
// qualifier only when a colour collides across genders; see src/lib/tees.js.
function teesFromCourseDetail(detail) {
  const male = (detail?.tees?.male || []).map(t => ({ ...t, gender: 'male' }))
  const female = (detail?.tees?.female || []).map(t => ({ ...t, gender: 'female' }))
  return [...male, ...female]
    .filter(t => t && t.tee_name)
    .map(t => ({ name: t.tee_name, slope: t.slope_rating, rating: t.course_rating, par: t.par_total, gender: t.gender }))
}

// The round's own tee, synthesised from its round-level course fields. Used as a
// guaranteed dropdown option so the TEE column is always a real <select>, even
// when rounds.tees isn't cached and the course API is unreachable (e.g. local
// `npm run dev` with no VITE_GOLF_API_KEY).
function roundPrimaryTee(round) {
  const par = round.par_total
    ?? (Array.isArray(round.holes) ? (round.holes.reduce((a, h) => a + (h?.par || 0), 0) || null) : null)
  if (round.slope_rating == null && round.course_rating == null && par == null) return null
  return { name: round.tee_name || 'Course', slope: round.slope_rating ?? null, rating: round.course_rating ?? null, par }
}

// "Handicaps" card: per-player tee dropdown + WHS course/playing handicaps.
// The TEE column is the first after the player name; selecting a tee auto-fills
// slope/rating/par, recomputes Course + Playing, and saves to player_rounds (any
// trip member may change any tee). Works on completed rounds too.
function HandicapCalculator({ round, players, allowance, playerRoundsMap, onChangeTee, readOnly = false, open = false }) {
  const [apiTees, setApiTees] = useState(null) // tees fetched from the API when rounds.tees is empty
  // A course-level allowance override (rounds.handicap_allowance) wins over the
  // trip default for this round's Playing column.
  const alw = effectiveAllowance(round, allowance)
  const cachedTees = Array.isArray(round.tees) ? round.tees.filter(t => t && t.name) : []
  // Tee options, best source first: cached rounds.tees → API-fetched tees → none.
  // Always include the round's own (synthesised) tee so the column is a real
  // <select> even with no multi-tee data available.
  const sourceTees = cachedTees.length ? cachedTees : (apiTees || [])
  const primaryTee = roundPrimaryTee(round)
  const combinedTees = (primaryTee && !sourceTees.some(t => t.name === primaryTee.name))
    ? [primaryTee, ...sourceTees]
    : sourceTees
  // Label tees by colour, adding a minimal (W) qualifier to the women's box only
  // where a colour collides across genders (see src/lib/tees.js).
  const tees = labelTees(combinedTees)
  const hasCourse = round.slope_rating != null || tees.length > 0
  // Round's primary tee — the default when a player has no saved tee. Match the
  // stored tee_name against the label first, then the gender-stripped colour so
  // legacy names (saved before qualifiers existed) still resolve.
  const defaultTeeName = (
    tees.find(t => t.label === round.tee_name)
    ?? tees.find(t => t.color === stripTeeGender(round.tee_name))
  )?.label ?? tees[0]?.label ?? null

  // If the round has no cached tees, pull the full tee list from the golf course
  // API the first time the section is expanded (the synthesised primary tee
  // already keeps the dropdown working meanwhile). Best-effort caches back to
  // rounds.tees (RLS permitting).
  useEffect(() => {
    if (!open) return
    const cached = Array.isArray(round.tees) ? round.tees.filter(t => t && t.name) : []
    if (import.meta.env.DEV) {
      console.debug('[Handicaps] expand round', round.id, { 'round.tees': round.tees, golfcourse_id: round.golfcourse_id })
    }
    if (cached.length || apiTees != null || !round.golfcourse_id) return
    let cancelled = false
    ;(async () => {
      try {
        const detail = await getCourseDetails(round.golfcourse_id)
        const t = teesFromCourseDetail(detail)
        if (import.meta.env.DEV) {
          console.debug('[Handicaps] API tees for round', round.id, t)
        }
        if (cancelled) return
        setApiTees(t)
        if (t.length) supabase.from('rounds').update({ tees: t }).eq('id', round.id)
      } catch (e) {
        if (import.meta.env.DEV) console.debug('[Handicaps] API tee fetch failed:', e?.message)
        if (!cancelled) setApiTees([])
      }
    })()
    return () => { cancelled = true }
  }, [open, round.id, round.golfcourse_id, round.tees, apiTees])

  // FIXED column widths (not `auto`) so every row — header and data — shares the
  // same tracks and each column is a straight vertical line, regardless of the
  // Tee dropdown's or a number's rendered width. Player takes the slack; the four
  // numeric columns are compact + right-aligned.
  // Absolute Course/Playing handicaps are hidden on non-18-hole rounds: a short
  // course's rating-vs-par gap inflates them by ~20 (The Dozen's 62.1 vs par 42 turns
  // a 6.4 into a 26). Shots-off-the-low cancels that offset, so those rounds show tee +
  // shots only. 18-hole rounds are unaffected and keep the full Idx / CH / PH / SO set.
  const show18 = roundHoleCount(round) === 18
  const grid = { display: 'grid', gridTemplateColumns: show18 ? 'minmax(0, 1fr) 56px 38px 32px 32px 30px' : 'minmax(0, 1fr) 56px 38px 30px', alignItems: 'center', gap: 6 }
  const numCell = { fontSize: 13, textAlign: 'right' }
  const headCell = { fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--slate)' }
  const muted = { color: 'var(--slate)', fontStyle: 'italic', textAlign: 'center', padding: 14, fontSize: 13 }
  const teeSelect = { width: '100%', fontSize: 12, fontWeight: 600, color: 'var(--ink)', fontFamily: 'inherit', border: '1px solid var(--line)', borderRadius: 6, padding: '4px 4px', background: '#fff', boxSizing: 'border-box' }

  // Course HCP uses each player's individual tee (WHS). Playing handicap is the
  // absolute round(courseHCP * allowance/100) per player (the PLAYING column).
  const rows = players.map(p => {
    const saved = playerRoundsMap?.[`${round.id}:${p.id}`]
    const tee = resolvePlayerTee(round, saved)
    // Displayed Course Handicap is the rounded value; Playing Handicap is rounded
    // ONCE from the RAW unrounded course handicap (official WHS order of ops).
    const rawCH = rawCourseHandicapForTee(p.handicap_index, tee.slope, tee.rating, tee.par)
    const courseHCP = rawCH == null ? null : Math.round(rawCH)
    const playing = rawCH == null ? null : Math.round(rawCH * (alw / 100))
    return { id: p.id, name: p.name, idx: p.handicap_index, courseHCP, playing, teeName: saved?.tee_name ?? defaultTeeName, player: p }
  })
  // SHOTS OFF = shots given = playing HCP minus the LOWEST playing HCP among this
  // round's players (the scratch player shows 0). This is the stroke-dot count the
  // scorecard assigns per player, made transparent here.
  const validPlaying = rows.filter(r => r.playing != null).map(r => r.playing)
  const minPlaying = validPlaying.length ? Math.min(...validPlaying) : 0
  rows.forEach(r => { r.shotsOff = r.playing == null ? null : Math.max(0, r.playing - minPlaying) })

  // Target sort order (by playing HCP, then name for stable ties) and a lookup
  // for fresh per-row values regardless of displayed order.
  const targetOrder = rows.slice()
    .sort((a, b) => (a.playing ?? 999) - (b.playing ?? 999) || a.name.localeCompare(b.name))
    .map(r => r.id)
  const targetKey = targetOrder.join(',')
  const rowById = new Map(rows.map(r => [r.id, r]))

  // The row ORDER actually rendered. Values update instantly (from rowById), but
  // the order freezes for 1.5s after a tee change so the user can read the new
  // number before the row jumps. The timer resets on each further change.
  const [displayOrder, setDisplayOrder] = useState(() => targetOrder)
  const rowElemsRef = useRef(new Map()) // id -> row DOM node (for FLIP)
  const prevTopsRef = useRef(new Map()) // id -> offsetTop captured at the last commit
  useEffect(() => {
    const t = setTimeout(() => {
      setDisplayOrder(prev => (prev.join(',') === targetKey ? prev : targetOrder))
    }, 1500)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey])

  // FLIP: after the rows reorder, glide each moved row from its old slot to its
  // new one instead of snapping. offsetTop is independent of scroll and of any
  // in-flight transform, so interrupted animations re-target cleanly.
  useLayoutEffect(() => {
    const nodes = rowElemsRef.current
    const prev = prevTopsRef.current
    const next = new Map()
    nodes.forEach((node, id) => { if (node) next.set(id, node.offsetTop) })
    nodes.forEach((node, id) => {
      if (!node) return
      const oldTop = prev.get(id)
      const newTop = next.get(id)
      if (oldTop != null && oldTop !== newTop) {
        node.style.transition = 'none'
        node.style.transform = `translateY(${oldTop - newTop}px)` // invert
        requestAnimationFrame(() => {                              // play
          node.style.transition = 'transform 0.35s ease'
          node.style.transform = ''
        })
      }
    })
    prevTopsRef.current = next
  })

  // Render in the frozen order; append any players not yet placed (e.g. newly
  // added) so nothing is dropped before the next re-sort.
  const orderedRows = []
  const placed = new Set()
  for (const id of displayOrder) { const r = rowById.get(id); if (r) { orderedRows.push(r); placed.add(id) } }
  for (const id of targetOrder) if (!placed.has(id)) orderedRows.push(rowById.get(id))

  function playingColor(v) {
    if (v == null) return 'var(--slate)'
    if (v === 0) return 'var(--slate)'
    if (v <= 9) return 'var(--ink)'
    if (v <= 18) return 'var(--primary)'
    return 'var(--bad)'
  }

  const allNull = rows.every(r => r.idx == null)

  if (!open) return null
  return (
    <div style={{ marginTop: 8 }}>
      {(
        <div style={{ border: '1px solid var(--line)', borderRadius: 8, overflow: 'hidden' }}>
          {!hasCourse ? (
            <div style={muted}>Set a course to calculate handicaps</div>
          ) : allNull ? (
            <div style={muted}>Add player handicaps in the Players tab</div>
          ) : (
            <>
              <div style={{ ...grid, padding: '8px 10px', background: 'var(--paper-2)', borderBottom: '1px solid var(--line)' }}>
                <span style={headCell}>Player</span>
                <span style={headCell}>Tee</span>
                <span style={{ ...headCell, textAlign: 'right' }}>Idx</span>
                {show18 && <span style={{ ...headCell, textAlign: 'right' }}>CH</span>}
                {show18 && <span style={{ ...headCell, textAlign: 'right' }}>PH</span>}
                <span style={{ ...headCell, textAlign: 'right' }}>SO</span>
              </div>
              {orderedRows.map((r, i) => (
                <div key={r.id}
                  ref={node => { const m = rowElemsRef.current; if (node) m.set(r.id, node); else m.delete(r.id) }}
                  style={{ ...grid, padding: '8px 10px', borderBottom: i === orderedRows.length - 1 ? 'none' : '1px solid var(--paper-2)' }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', lineHeight: 1.2, overflowWrap: 'break-word', wordBreak: 'normal' }}>{r.name}</span>
                  {tees.length > 0 ? (
                    <select
                      style={teeSelect}
                      value={r.teeName ?? ''}
                      disabled={readOnly}
                      onChange={e => onChangeTee(round, r.player, tees.find(t => t.label === e.target.value))}
                    >
                      {tees.map((t, ti) => <option key={`${t.label}-${ti}`} value={t.label}>{t.label}</option>)}
                    </select>
                  ) : (
                    <span style={{ fontSize: 12, color: 'var(--slate)' }}>{r.teeName ?? round.tee_name ?? '—'}</span>
                  )}
                  <span style={{ ...numCell, color: r.idx == null ? 'var(--slate)' : 'var(--ink-2)' }}>{r.idx ?? 'TBD'}</span>
                  {show18 && <span style={{ ...numCell, color: 'var(--ink-2)' }}>{r.courseHCP ?? '—'}</span>}
                  {show18 && <span style={{ ...numCell, fontWeight: 700, color: 'var(--primary)' }}>{r.playing ?? '—'}</span>}
                  <span style={{ ...numCell, fontWeight: 700, color: 'var(--primary)' }}>{r.shotsOff ?? '—'}</span>
                </div>
              ))}
              <div style={{ background: 'var(--paper-2)', padding: '8px 10px', fontSize: 11, color: 'var(--slate)', fontStyle: 'italic' }}>
                {round.handicap_allowance != null
                  ? `Allowance: ${alw}% (course override)`
                  : (allowance == null ? 'Allowance: 100% (default)' : `Allowance: ${alw}%`)}
                {!show18 && ' · CH/PH hidden on short rounds (inflated); SO = strokes received'}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}

const editRowStyle = { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 8 }
const lockToastStyle = { flexBasis: '100%', fontSize: 12, color: 'var(--bad)', padding: '6px 10px', background: 'rgba(192,57,43,0.08)', borderRadius: 6, border: '1px solid rgba(192,57,43,0.2)' }

// Course-card action toolbar: a row of equal-weight navy-outline pills (icon +
// label), centered at the bottom of the card. Handicaps · Tournament · Edit.
const toolbarRowStyle = { display: 'flex', gap: 8, marginTop: 12 }
const toolbarPillStyle = { flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, background: '#fff', border: '1px solid var(--primary)', color: 'var(--primary)', fontSize: 12, fontWeight: 700, borderRadius: 20, padding: '7px 8px', cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap', width: '100%' }
const nameEditBtnStyle = { background: 'none', border: 'none', padding: 2, cursor: 'pointer', color: 'var(--slate)', display: 'inline-flex', alignItems: 'center', flexShrink: 0, fontFamily: 'inherit' }
const toolbarPillDisabledStyle = { ...toolbarPillStyle, opacity: 0.4, cursor: 'not-allowed', borderColor: 'var(--line)', color: 'var(--slate)' }
const ICON = { width: 13, height: 13, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }
const IconHandicaps = () => <svg {...ICON}><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>
const IconTournament = () => <svg {...ICON}><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>
const IconEdit = () => <svg {...ICON}><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5Z"/></svg>
const IconChevronDown = () => <svg {...ICON} width="11" height="11"><polyline points="6 9 12 15 18 9"/></svg>

function EditCourseButton({ round, locked, lockReason, onEditCourse }) {
  const [toast, setToast] = useState(false) // tap-to-show message (mobile-safe)
  const timer = useRef(null)

  function showToast() {
    setToast(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(false), 3000)
  }
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  if (locked) {
    // A score-lock can be undone by clearing scores; a date-lock (past round)
    // cannot, so each explains itself differently.
    const message = lockReason === 'scored'
      ? 'Locked. Scores have been entered. Delete all scores to change the course.'
      : 'Scoring has started, so the course cannot be changed'
    return (
      <>
        <button style={toolbarPillDisabledStyle} onClick={showToast}><IconEdit />Edit</button>
        {toast && createPortal(<div style={{ position: 'fixed', left: '50%', bottom: 24, transform: 'translateX(-50%)', zIndex: 1000, ...lockToastStyle, flexBasis: 'auto', maxWidth: '90%' }}>{message}</div>, document.body)}
      </>
    )
  }
  return (
    <button style={toolbarPillStyle} onClick={() => onEditCourse(round)}><IconEdit />Edit</button>
  )
}

const typeBadgeBase = { fontSize: 10, fontWeight: 600, padding: '3px 8px', borderRadius: 20, textTransform: 'uppercase', letterSpacing: '0.5px', fontFamily: 'inherit', whiteSpace: 'nowrap' }
const typeBadgeTour = { ...typeBadgeBase, background: 'rgba(27,63,110,0.1)', color: 'var(--primary)', border: '1px solid var(--primary)' }
const typeBadgePrac = { ...typeBadgeBase, background: 'var(--paper-2)', color: 'var(--slate)', border: '1px solid var(--line)' }
const typeBadgeNone = { ...typeBadgeBase, background: 'var(--paper-2)', color: 'var(--mist)', border: '1px dashed var(--mist)' }

// round_type meta. 'none' = "not decided yet" (hidden elsewhere in the app); the
// commissioner picks Tournament or Practice here.
const ROUND_TYPE_META = {
  tournament: { label: 'Tournament', style: typeBadgeTour },
  practice: { label: 'Practice', style: typeBadgePrac },
  none: { label: 'Not Set', style: typeBadgeNone },
}

function RoundTypeBadge({ round, isCommissioner, onChange }) {
  const [open, setOpen] = useState(false)
  const [rect, setRect] = useState(null) // trigger position, for the portaled menu
  const ref = useRef(null)     // trigger
  const menuRef = useRef(null) // portaled menu
  const type = round.round_type || 'tournament'
  const { label, style } = ROUND_TYPE_META[type] || ROUND_TYPE_META.tournament

  // Close on outside click / reposition on scroll/resize while open. The menu is
  // portaled to document.body, so "outside" must also exclude the menu itself.
  useEffect(() => {
    if (!open) return
    function onDoc(e) {
      const inTrigger = ref.current && ref.current.contains(e.target)
      const inMenu = menuRef.current && menuRef.current.contains(e.target)
      if (!inTrigger && !inMenu) setOpen(false)
    }
    function reposition() { if (ref.current) setRect(ref.current.getBoundingClientRect()) }
    document.addEventListener('mousedown', onDoc)
    window.addEventListener('scroll', reposition, true)
    window.addEventListener('resize', reposition)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      window.removeEventListener('scroll', reposition, true)
      window.removeEventListener('resize', reposition)
    }
  }, [open])

  function toggle() {
    if (!open && ref.current) setRect(ref.current.getBoundingClientRect())
    setOpen(o => !o)
  }

  function pick(val) { setOpen(false); onChange(round, val) }

  if (!isCommissioner) return <span style={style}>{label}</span>

  // Portaled menu — escapes any overflow:hidden/auto ancestor. Positioned fixed
  // from the trigger rect; flips upward when there's no room below.
  let menu = null
  if (open && rect) {
    const spaceBelow = window.innerHeight - rect.bottom
    const dropUp = spaceBelow < 230 && rect.top > spaceBelow
    const menuStyle = {
      position: 'fixed',
      right: Math.max(8, window.innerWidth - rect.right),
      ...(dropUp ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }),
      zIndex: 1000, background: '#fff', border: '1px solid var(--line)', borderRadius: 8,
      boxShadow: 'var(--shadow-pop)', overflow: 'hidden', minWidth: 150,
    }
    menu = createPortal(
      <div ref={menuRef} style={menuStyle}>
        {[['tournament', 'Tournament'], ['practice', 'Practice'], ['none', 'Not Set']].map(([val, txt]) => {
          const active = val === type
          return (
            <div key={val} onClick={() => { if (!active) pick(val); else setOpen(false) }}
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, padding: '10px 14px', cursor: 'pointer', color: 'var(--ink)' }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--paper-2)' }}
              onMouseLeave={e => { e.currentTarget.style.background = '#fff' }}>
              <span>{txt}</span>
              {active && <Icon name="check" size={14} style={{ color: 'var(--primary)' }} />}
            </div>
          )
        })}
      </div>,
      document.body,
    )
  }

  return (
    <span ref={ref} style={{ position: 'relative', flex: 1, display: 'flex' }}>
      <button style={toolbarPillStyle} onClick={toggle}><IconTournament />{label}<IconChevronDown /></button>
      {menu}
    </span>
  )
}

const cdRow = (last) => ({ display: 'grid', gridTemplateColumns: '72px 1fr', alignItems: 'baseline', padding: '4px 0', borderBottom: last ? 'none' : '1px solid var(--paper-2)' })
const cdLabel = { fontSize: 9, fontWeight: 600, letterSpacing: '1.5px', textTransform: 'uppercase', color: 'var(--slate)' }
const cdValue = { fontSize: 12, fontWeight: 600, color: 'var(--ink)' }
// Per-pairing tee-time rows inside the round card: label left, shared cell right.
const teeRowsStyle = { display: 'grid', gap: 2 }
const teeRowStyle = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, minHeight: 28 }

function locationText(r) {
  if (r.location_city && r.location_state) return `${r.location_city}, ${r.location_state}`
  return r.location_city || r.location_state || '—'
}
function parText(r) {
  let par = r.par_total
  let holes = r.number_of_holes
  if (par == null && Array.isArray(r.holes) && r.holes.length) {
    par = r.holes.reduce((sum, h) => sum + (h?.par || 0), 0)
    holes = r.holes.length
  }
  return par != null ? `Par ${par} · ${holes || 18} holes` : '—'
}

// Labels for empty (non-golf) days, by stored schedule type.
const DAY_PLACEHOLDER_META = {
  travel:   { label: 'Travel Day',        accent: 'var(--primary)' },
  non_golf: { label: 'Non-Golf Day',      accent: 'var(--primary)' },
  unknown:  { label: 'Not Scheduled Yet', accent: 'var(--mist)' },
}
const roundNumLabel = { fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.8px', color: 'var(--slate)', marginBottom: 6 }

// Day-card chrome (navy bar Today badge, bottom text-link actions, non-golf type label).
const todayBadgeStyle = { fontSize: 10, fontWeight: 700, letterSpacing: '0.5px', color: 'var(--primary)', background: '#fff', borderRadius: 10, padding: '1px 8px' }
const dayActionsRowStyle = { display: 'flex', gap: 18, flexWrap: 'wrap', marginTop: 14, borderTop: '1px solid var(--paper-2)', paddingTop: 10 }
const dayActionLinkStyle = { background: 'none', border: 'none', color: 'var(--primary)', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', padding: 0 }
const dayTypeLabelStyle = { fontSize: 13, fontWeight: 600, color: 'var(--slate)' }

// One golf round: unchanged content (name, rating/slope, location, par) plus the
// new bottom toolbar (Handicaps · Tournament · Edit). Own hcOpen state so the
// Handicaps pill toggles the handicaps table below.
function GolfRoundEntry({ round: r, roundIndex, roundCount, isCommissioner, readOnly, allowance, calcPlayers, playerRounds, locked, lockReason, muted = false, showRecap = false, roundPairings = [], playersById = {}, teeSlots = 1, teeEditable = false, onSaveTeeTime, onEditCourse, onRoundTypeChange, onChangePlayerTee, onEditName }) {
  const [hcOpen, setHcOpen] = useState(false)
  // Completed rounds read muted (lower emphasis) so live/upcoming rounds stand out —
  // but stay fully tappable (not disabled), so the handicap recap still opens.
  const entryStyle = { background: 'var(--bg0)', border: '1px solid var(--bg3)', borderRadius: 'var(--radius-sm)', padding: '10px 12px', marginBottom: roundIndex === roundCount - 1 ? 0 : 10, ...(muted ? { opacity: 0.62 } : null) }
  // Tee times: the same per-pairing cells as the Tee times tab (shared TeeTimeCell,
  // one row per pairing slot, stored as trip-local display strings in tee_time_1…5).
  // A commissioner edits them here or there; everyone else sees the set times, or
  // "Not set yet" while none are.
  const allSlots = Array.from({ length: teeSlots }, (_, i) => i + 1)
  const teeRows = teeEditable ? allSlots : allSlots.filter(slot => r[`tee_time_${slot}`])
  return (
    <div style={entryStyle}>
      {roundCount > 1 && <div style={roundNumLabel}>Round {roundIndex + 1}</div>}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--ink)' }}>{r.club_name || r.course_name}</div>
          {isCommissioner && !readOnly && (
            <button style={nameEditBtnStyle} onClick={() => onEditName(r)} aria-label="Edit course name"><IconEdit /></button>
          )}
        </div>
        {r.club_name && r.course_name && r.course_name !== r.club_name && (
          <div style={{ fontSize: '12px', color: 'var(--slate)', marginTop: '1px' }}>{r.course_name}</div>
        )}
        {(r.course_rating != null || r.slope_rating != null) && (
          <div style={{ fontSize: '11px', color: 'var(--slate)', marginTop: '3px' }}>
            Rating: {r.course_rating ?? '—'} · Slope: {r.slope_rating ?? '—'}
          </div>
        )}
      </div>
      <div style={{ paddingTop: 8 }}>
        <div style={cdRow(false)}><span style={cdLabel}>Location</span><span style={cdValue}>{locationText(r)}</span></div>
        <div style={cdRow(false)}><span style={cdLabel}>Par</span><span style={cdValue}>{parText(r)}</span></div>
        <div style={{ ...cdRow(true), alignItems: 'start' }}>
          <span style={{ ...cdLabel, paddingTop: 4 }}>Tee times</span>
          {teeRows.length === 0
            ? <span style={{ ...cdValue, color: 'var(--slate)', paddingTop: 2 }}>Not set yet</span>
            : (
              <div style={teeRowsStyle}>
                {teeRows.map(slot => (
                  <div key={slot} style={teeRowStyle}>
                    <span style={cdValue}>Pairing {slot}</span>
                    <TeeTimeCell round={r} slot={slot} isCommissioner={teeEditable} onSave={onSaveTeeTime} size="sm" />
                  </div>
                ))}
              </div>
            )}
        </div>
      </div>
      <div style={toolbarRowStyle}>
        <button style={{ ...toolbarPillStyle, ...(hcOpen ? { background: 'var(--primary)', color: '#fff' } : null) }} onClick={() => setHcOpen(o => !o)}><IconHandicaps />Handicaps</button>
        {isCommissioner && <RoundTypeBadge round={r} isCommissioner onChange={onRoundTypeChange} />}
        {isCommissioner && <EditCourseButton round={r} locked={locked} lockReason={lockReason} onEditCourse={onEditCourse} />}
      </div>
      <HandicapCalculator round={r} players={calcPlayers} allowance={allowance} playerRoundsMap={playerRounds} onChangeTee={onChangePlayerTee} readOnly={readOnly} open={hcOpen} />
      {hcOpen && showRecap && (
        <RoundStrokesRecap round={r} pairings={roundPairings} playersById={playersById} playerRounds={playerRounds} allowance={allowance} />
      )}
    </div>
  )
}

// Post-round handicap recap shown under the Handicaps section once a round is
// completed. Per pairing, per player: the tee played that round (from player_rounds,
// NOT the player's current default) and the strokes received — the shots-off-the-low
// WITHIN that pairing, via the shared pairingShots path, so these match the scorecard
// dots, the leaderboards and the stats exactly. Course handicap is shown ONLY on
// 18-hole rounds; on short rounds (e.g. The Dozen, rating 62.1 vs par 42) the absolute
// course/playing handicap is inflated by ~20, while shots-off-low cancels that out —
// so short rounds show tee + strokes only.
function RoundStrokesRecap({ round, pairings, playersById, playerRounds, allowance }) {
  const alw = effectiveAllowance(round, allowance)
  const show18 = roundHoleCount(round) === 18
  const grid = { display: 'grid', gridTemplateColumns: show18 ? 'minmax(0, 1fr) 70px 40px 54px' : 'minmax(0, 1fr) 90px 60px', alignItems: 'center', gap: 6, padding: '7px 10px' }
  const headCell = { fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--muted)' }
  const numCell = { fontSize: 13, textAlign: 'right', color: 'var(--ink)' }
  return (
    <div style={{ marginTop: 8, border: '1px solid var(--bg3)', borderRadius: 8, overflow: 'hidden' }}>
      <div style={{ padding: '7px 10px', background: 'var(--accent-bg)', borderBottom: '1px solid var(--bg3)', fontSize: 11, fontWeight: 700, color: 'var(--ink-soft)' }}>
        Strokes received · matches the scorecard
      </div>
      {pairings.map((grp, gi) => {
        const ids = grp.players.filter(id => playersById[id])
        const shots = pairingShots(round, ids, id => playersById[id]?.handicap_index, id => playerRounds[`${round.id}:${id}`], alw)
        return (
          <div key={grp.pairingNumber ?? gi}>
            <div style={{ ...grid, background: 'var(--bg2)', borderTop: gi === 0 ? 'none' : '1px solid var(--bg3)' }}>
              <span style={headCell}>Pairing {grp.pairingNumber ?? gi + 1}</span>
              <span style={{ ...headCell, textAlign: 'right' }}>Tee</span>
              {show18 && <span style={{ ...headCell, textAlign: 'right' }}>CH</span>}
              <span style={{ ...headCell, textAlign: 'right' }}>Strokes</span>
            </div>
            {ids.map((id) => {
              const p = playersById[id]
              const saved = playerRounds[`${round.id}:${id}`]
              const teeName = saved?.tee_name || round.tee_name || '—'
              let ch = null
              if (show18) {
                const tee = resolvePlayerTee(round, saved)
                const raw = rawCourseHandicapForTee(p?.handicap_index, tee.slope, tee.rating, tee.par)
                ch = raw == null ? null : Math.round(raw)
              }
              return (
                <div key={id} style={{ ...grid, borderTop: '1px solid var(--bg2)' }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p?.name || 'Player'}</span>
                  <span style={{ fontSize: 12, color: 'var(--muted)', textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{teeName}</span>
                  {show18 && <span style={numCell}>{ch ?? '—'}</span>}
                  <span style={{ ...numCell, fontWeight: 700, color: 'var(--primary)' }}>{shots.get(id) ?? 0}</span>
                </div>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}

// Manual name editor (pencil next to the course name): rename the course's
// primary display name and set an optional scorecard pill name (blank → auto).
function NameEditModal({ round, saving, onSave, onClose }) {
  const [name, setName] = useState(round.club_name || round.course_name || '')
  const [scName, setScName] = useState(round.scorecard_name || '')
  return (
    <div style={s.modalOverlay} onClick={() => !saving && onClose()}>
      <div style={s.modalSheet} onClick={e => e.stopPropagation()}>
        <div style={s.modalTitle}>
          <span>Edit Course Name</span>
          <button style={s.modalClose} onClick={onClose} aria-label="Close"><Icon name="close" size={14} /></button>
        </div>
        <div style={modalFieldLabel}>Course name</div>
        <input style={modalInput} value={name} onChange={e => setName(e.target.value)} placeholder="Course name" />
        <div style={modalFieldLabel}>Scorecard display name</div>
        <input style={modalInput} value={scName} onChange={e => setScName(e.target.value)} placeholder="e.g. The Loop – Red" />
        <div style={{ fontSize: 11, color: 'var(--slate)', marginTop: 6 }}>Shown on the round pill in the Scores tab. Leave blank to use the course sub-name automatically.</div>
        <button style={{ ...pc.saveBtn, width: '100%', marginTop: 16 }} disabled={saving} onClick={() => onSave(name, scName)}>{saving ? 'Saving…' : 'Save'}</button>
      </div>
    </div>
  )
}

function CoursesPage({ data, isCommissioner, readOnly = false, onEditCourse, onEditName, allowance, scoredRounds, onRoundTypeChange, onChangePlayerTee, onSaveTeeTime, onAddRound, onEditStay, onAddStay, onEditMeal, onAddMeal }) {
  if (!data) return <div style={s.muted}>Loading…</div>
  const { days, roundsByDate, scheduleByDate, players, playerRounds, stays = [], mealsByDate = {}, pairingsByRound = {}, playersByRound = {}, holesByRoundPlayer = {} } = data
  if (!days || days.length === 0) {
    return <Card title="Schedule"><div style={s.muted}>Course schedule will appear once the trip dates are set.</div></Card>
  }
  // Local "today" — recomputed every render so past/today flips naturally at midnight.
  // NOTE: the app stores no trip time zone, so (like Home's tee-times card) this uses
  // the phone's clock. scheduleRoundState takes the date explicitly, so the moment a
  // trip time zone exists it can be fed in here without touching the helper.
  const now = new Date()
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const stateCtx = { assignedByRound: playersByRound, holesByRoundPlayer }
  const playersById = {}; players.forEach(p => { playersById[p.id] = p })
  // Same per-pairing slot count the Tee times tab uses, so both pages show the same rows.
  const teeSlots = teeSlotCount(players.length)
  return (
    <>
      {days.map(date => {
        const dayRounds = roundsByDate[date] || []
        const dayMeals = mealsByDate[date] || []
        const stay = stays.find(st => st.check_in === date) || null // lodging shows only on its check-in day
        const dayType = scheduleByDate[date]
        const isPast = date < todayIso
        const isToday = date === todayIso
        const typeLabel = dayRounds.length === 0 && dayType && dayType !== 'unknown' ? DAY_PLACEHOLDER_META[dayType]?.label : null
        return (
          // The day card stays fully interactive: completed rounds are muted per-round
          // (below) rather than dimming the whole day, so their handicap recap stays
          // tappable even once the day is past.
          <div key={date} style={HOME_CARD}>
            <div style={{ ...s.cardHeader, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>{fmtDayLong(date)}</span>
              {isToday && <span style={todayBadgeStyle}>Today</span>}
            </div>
            <div style={s.cardBody}>
              {dayRounds.map((r, i, arr) => {
                // The Handicaps table is a per-course reference for the whole
                // roster — always list every trip player. (Previously it filtered
                // to players in a pairing for the round, so a partial pairing hid
                // everyone not yet assigned; rounds with no pairings showed all.)
                const calcPlayers = players
                const scoreLocked = scoredRounds?.has(r.id)
                const locked = scoreLocked || (r.date != null && r.date < todayIso)
                const lockReason = scoreLocked ? 'scored' : 'past'
                const state = scheduleRoundState(r, stateCtx, todayIso, nowMinutes)
                // Post-round handicap recap: per-pairing strokes received (dots), shown
                // once a scoring round is completed and it has pairings to group by.
                const roundPairings = pairingsByRound[r.id] || []
                const showRecap = state === 'completed' && !isPracticeRound(r) && roundPairings.length > 0
                return (
                  <GolfRoundEntry
                    key={r.id} round={r} roundIndex={i} roundCount={arr.length}
                    isCommissioner={isCommissioner} readOnly={readOnly} allowance={allowance}
                    calcPlayers={calcPlayers} playerRounds={playerRounds} locked={locked} lockReason={lockReason}
                    muted={state === 'completed'} showRecap={showRecap} roundPairings={roundPairings} playersById={playersById}
                    teeSlots={teeSlots} teeEditable={isCommissioner && !readOnly && !isPast} onSaveTeeTime={onSaveTeeTime}
                    onEditCourse={onEditCourse} onEditName={onEditName} onRoundTypeChange={onRoundTypeChange} onChangePlayerTee={onChangePlayerTee}
                  />
                )
              })}
              {typeLabel && <div style={dayTypeLabelStyle}>{typeLabel}</div>}
              <MealsSection meals={dayMeals} isCommissioner={isCommissioner} onEditMeal={onEditMeal} />
              {stay && <LodgingRow stay={stay} isCommissioner={isCommissioner} onEditStay={onEditStay} />}
              {isCommissioner && !isPast && (
                <div style={dayActionsRowStyle}>
                  <button style={dayActionLinkStyle} onClick={() => onAddRound(date)}>+ Add Round</button>
                  <button style={dayActionLinkStyle} onClick={() => onAddMeal(date)}>+ Add Meal</button>
                  {!stay && <button style={dayActionLinkStyle} onClick={() => onAddStay(date)}>+ Add Lodging</button>}
                </div>
              )}
            </div>
          </div>
        )
      })}
    </>
  )
}

// ── Stays (lodging) + Meals ───────────────────────────────────────
// Shared visual tokens, matching the app's card/pill/field-row language.
const stayBannerStyle = { background: 'var(--paper-2)', border: '1px solid var(--line)', borderLeft: '5px solid var(--primary)', borderRadius: 10, padding: '14px', marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }
const stayLabelStyle = { fontSize: 11, fontWeight: 600, color: 'var(--slate)', textTransform: 'uppercase', letterSpacing: '0.5px' }
const stayTitleStyle = { fontSize: 15, fontWeight: 700, color: 'var(--ink-2)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
const staySubStyle = { fontSize: 12, color: 'var(--slate)', marginTop: 2 }
const mealsLabelStyle = { fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--slate)', margin: '14px 0 8px' }
const mealSubCardStyle = { background: 'var(--bg0)', border: '1px solid var(--bg3)', borderRadius: 'var(--radius-sm)', padding: '10px 12px', marginBottom: 8 }
const addActionStyle = { display: 'block', width: '100%', background: '#fff', border: '1px dashed var(--mist)', color: 'var(--primary)', fontSize: 12, fontWeight: 700, borderRadius: 6, padding: '9px 12px', cursor: 'pointer', fontFamily: 'inherit' }
const mealCustomInputStyle = { width: '100%', marginTop: 8, padding: '7px 10px', borderRadius: 6, border: '1px solid var(--line)', fontSize: 13, fontFamily: 'inherit', color: 'var(--ink)', boxSizing: 'border-box' }
const mealBadgeStyle = { ...typeBadgeBase, background: 'rgba(15,110,86,0.1)', color: 'var(--ok)', border: '1px solid var(--ok)' }
const modalFieldLabel = { fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--slate)', margin: '12px 0 5px' }
// Fixed height so text / date / time inputs render identically (native date/time
// inputs otherwise pick their own intrinsic height). Textareas override height:auto.
const modalInput = { width: '100%', height: 40, padding: '9px 11px', borderRadius: 8, border: '1px solid var(--line)', fontSize: 14, lineHeight: '20px', fontFamily: 'inherit', color: 'var(--ink)', boxSizing: 'border-box', background: '#fff', WebkitAppearance: 'none', appearance: 'none' }
const convertDayBtnStyle = { flex: 1, padding: '9px', background: '#fff', border: '1px solid var(--line)', borderRadius: 8, color: 'var(--slate)', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }
const removeRoundBtnStyle = { width: '100%', padding: '9px', background: '#fff', border: '1px solid rgba(192,57,43,0.4)', borderRadius: 8, color: 'var(--bad)', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }
const manualAddLinkStyle = { background: 'none', border: 'none', color: 'var(--primary)', fontSize: 13, fontWeight: 700, textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit', padding: 0, whiteSpace: 'nowrap' }
const editDetailsBtnStyle = { display: 'block', width: '100%', marginTop: 12, padding: '10px', background: '#fff', border: '1px solid var(--primary)', borderRadius: 8, color: 'var(--primary)', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }

// "AUG 13 – 16" (same month collapses to one label; cross-month shows both).
function fmtStayRange(ci, co) {
  const a = parseDate(ci), b = parseDate(co)
  if (!a && !b) return ''
  if (a && !b) return `${MO[a.getMonth()].toUpperCase()} ${a.getDate()}`
  if (!a && b) return `${MO[b.getMonth()].toUpperCase()} ${b.getDate()}`
  const am = MO[a.getMonth()].toUpperCase(), bm = MO[b.getMonth()].toUpperCase()
  return am === bm ? `${am} ${a.getDate()} – ${b.getDate()}` : `${am} ${a.getDate()} – ${bm} ${b.getDate()}`
}

// Two-line row styling shared by meals + lodging.
const mealLabelLineStyle = { fontSize: 10.5, fontWeight: 600, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--ok)' }
const lodgingLabelLineStyle = { fontSize: 10.5, fontWeight: 600, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--primary)' }
const scheduleRowStyle = { display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 'none', fontFamily: 'inherit', padding: '8px 0' }

// Compact meal row: teal uppercase "Meal · <type>" label, then
// "<bold restaurant> — <muted type, time>". Tap (commissioner) → edit modal.
function MealRow({ meal, isCommissioner, onEditMeal }) {
  const typeLabel = mealTypeLabel(meal)
  const name = (meal.location || '').trim() || 'Meal'
  const detail = [typeLabel, meal.meal_time].filter(Boolean).join(', ')
  const clickable = !!isCommissioner
  return (
    <button type="button" disabled={!clickable}
      onClick={clickable ? () => onEditMeal(meal) : undefined}
      style={{ ...scheduleRowStyle, cursor: clickable ? 'pointer' : 'default' }}>
      <div style={mealLabelLineStyle}>{typeLabel || 'Meal'}</div>
      <div style={{ fontSize: 13, marginTop: 2 }}>
        <span style={{ fontWeight: 700, color: 'var(--ink)' }}>{name}</span>
        {detail && <span style={{ color: 'var(--slate)' }}> · {detail}</span>}
      </div>
    </button>
  )
}

// "Meals" section: small label + compact rows (hairline between rows). Renders
// only when the day has meals — adding is the day card's "+ Add Meal" action.
function MealsSection({ meals = [], isCommissioner, onEditMeal }) {
  if (!meals.length) return null
  return (
    <div style={{ marginTop: 12 }}>
      <div style={mealsLabelStyle}>Meals</div>
      {meals.map((m, i) => (
        <div key={m.id} style={i > 0 ? { borderTop: '1px solid var(--paper-2)' } : undefined}>
          <MealRow meal={m} isCommissioner={isCommissioner} onEditMeal={onEditMeal} />
        </div>
      ))}
    </div>
  )
}

// Lodging row (check-in day only): indigo uppercase "Lodging" label, then two
// balanced columns — hotel name + address on the left, a "CHECK-IN" label above
// the date range on the right. Tap (commissioner) → edit modal.
function LodgingRow({ stay, isCommissioner, onEditStay }) {
  const name = (stay.hotel_name || '').trim() || 'Hotel'
  const range = fmtStayRange(stay.check_in, stay.check_out)
  const confFallback = !range && stay.confirmation ? `Conf. ${stay.confirmation}` : ''
  const address = (stay.address || '').trim()
  const clickable = !!isCommissioner
  return (
    <button type="button" disabled={!clickable}
      onClick={clickable ? () => onEditStay(stay) : undefined}
      style={{ ...scheduleRowStyle, marginTop: 12, cursor: clickable ? 'pointer' : 'default' }}>
      <div style={lodgingLabelLineStyle}>Lodging</div>
      {/* Left: hotel name + address. Right: CHECK-IN label above the date range. */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginTop: 2 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>
          {address && <div style={{ fontSize: 12, color: 'var(--slate)', marginTop: 2 }}>{address}</div>}
        </div>
        {range
          ? (
            <div style={{ flexShrink: 0, textAlign: 'right' }}>
              <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.5px', textTransform: 'uppercase', color: 'var(--slate)' }}>Check-in</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--primary)', marginTop: 2 }}>{range}</div>
            </div>
          )
          : confFallback && <span style={{ fontSize: 12, color: 'var(--slate)', flexShrink: 0 }}>{confFallback}</span>}
      </div>
    </button>
  )
}

// Meal add/edit modal. `meal` may be a real row (edit) or { day, __new } (add).
function MealModal({ meal, saving, onSave, onDelete, onClose }) {
  const isNew = !!meal.__new
  const [type, setType] = useState(meal.meal_type || 'dinner')
  const [custom, setCustom] = useState(meal.custom_label || '')
  const [location, setLocation] = useState(meal.location || '')
  const [time, setTime] = useState(displayToTimeInput(meal.meal_time))
  const [notes, setNotes] = useState(meal.notes || '')

  function submit() {
    onSave({
      id: isNew ? undefined : meal.id,
      day: meal.day,
      meal_type: type,
      custom_label: type === 'other' ? (custom.trim() || null) : null,
      location: location.trim() || null,
      meal_time: timeInputToDisplay(time) || null,
      notes: notes.trim() || null,
    })
  }
  return (
    <div style={s.modalOverlay} onClick={() => !saving && onClose()}>
      <div style={s.modalSheet} onClick={e => e.stopPropagation()}>
        <div style={s.modalTitle}>
          <span>{isNew ? 'Add Meal' : 'Edit Meal'}</span>
          <button style={s.modalClose} onClick={onClose} aria-label="Close"><Icon name="close" size={14} /></button>
        </div>
        <div style={modalFieldLabel}>Type</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {MEAL_TYPES.map(({ value, label }) => {
            const active = value === type
            return (
              <button key={value} onClick={() => setType(value)}
                style={{ ...mealBadgeStyle, cursor: 'pointer', padding: '5px 10px', ...(active ? { background: 'var(--ok)', color: '#fff' } : null) }}>
                {label}
              </button>
            )
          })}
        </div>
        {type === 'other' && (
          <>
            <div style={modalFieldLabel}>Custom label</div>
            <input style={modalInput} value={custom} onChange={e => setCustom(e.target.value)} placeholder="e.g. Team Cookout" />
          </>
        )}
        <div style={modalFieldLabel}>Restaurant / Location</div>
        <input style={modalInput} value={location} onChange={e => setLocation(e.target.value)} placeholder="e.g. The Steakhouse" />
        <div style={modalFieldLabel}>Time</div>
        {/* display:block + appearance:none forces iOS <input type=time> to honour
            width:100% (it otherwise shrinks to intrinsic content width). */}
        <input style={{ ...modalInput, display: 'block', WebkitAppearance: 'none', appearance: 'none' }} type="time" value={time} onChange={e => setTime(e.target.value)} />
        <div style={modalFieldLabel}>Notes (optional)</div>
        <textarea style={{ ...modalInput, height: 'auto', minHeight: 60, resize: 'vertical' }} value={notes} onChange={e => setNotes(e.target.value)} />
        <button style={{ ...s.editCourseBtn, width: '100%', marginTop: 16, padding: '11px', background: 'var(--primary)', color: '#fff', border: 'none', fontSize: 14, opacity: saving ? 0.6 : 1 }}
          onClick={submit} disabled={saving}>{saving ? 'Saving…' : (isNew ? 'Add Meal' : 'Save Meal')}</button>
        {!isNew && (
          <button style={{ width: '100%', marginTop: 8, padding: '9px', background: 'none', border: 'none', color: 'var(--bad)', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}
            onClick={() => onDelete(meal)} disabled={saving}>Delete Meal</button>
        )}
      </div>
    </div>
  )
}

// Stay add/edit modal. `stay` may be a real row (edit) or { __new } (add).
function StayModal({ stay, saving, tripStartDate, tripEndDate, onSave, onDelete, onClose }) {
  const isNew = !!stay.__new
  const [hotel, setHotel] = useState(stay.hotel_name || '')
  const [address, setAddress] = useState(stay.address || '')
  const [checkIn, setCheckIn] = useState(stay.check_in || (isNew ? (tripStartDate || '') : ''))
  const [checkOut, setCheckOut] = useState(stay.check_out || (isNew ? (tripEndDate || '') : ''))
  const [confirmation, setConfirmation] = useState(stay.confirmation || '')
  const [notes, setNotes] = useState(stay.notes || '')

  function submit() {
    onSave({
      id: isNew ? undefined : stay.id,
      hotel_name: hotel.trim() || null,
      address: address.trim() || null,
      check_in: checkIn || null,
      check_out: checkOut || null,
      confirmation: confirmation.trim() || null,
      notes: notes.trim() || null,
    })
  }
  return (
    <div style={s.modalOverlay} onClick={() => !saving && onClose()}>
      <div style={s.modalSheet} onClick={e => e.stopPropagation()}>
        <div style={s.modalTitle}>
          <span>{isNew ? 'Add Stay' : 'Edit Stay'}</span>
          <button style={s.modalClose} onClick={onClose} aria-label="Close"><Icon name="close" size={14} /></button>
        </div>
        <div style={modalFieldLabel}>Hotel name</div>
        <input style={modalInput} value={hotel} onChange={e => setHotel(e.target.value)} placeholder="e.g. Marriott Downtown" />
        <div style={modalFieldLabel}>Address (optional)</div>
        <input style={modalInput} value={address} onChange={e => setAddress(e.target.value)} placeholder="e.g. 123 Main St, Scottsdale, AZ" />
        <div style={{ display: 'flex', gap: 10 }}>
          <div style={{ flex: 1 }}>
            <div style={modalFieldLabel}>Check-in</div>
            <input style={modalInput} type="date" value={checkIn} onChange={e => setCheckIn(e.target.value)} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={modalFieldLabel}>Check-out</div>
            <input style={modalInput} type="date" value={checkOut} onChange={e => setCheckOut(e.target.value)} />
          </div>
        </div>
        <div style={modalFieldLabel}>Confirmation # (optional)</div>
        <input style={modalInput} value={confirmation} onChange={e => setConfirmation(e.target.value)} />
        <div style={modalFieldLabel}>Notes (optional)</div>
        <textarea style={{ ...modalInput, height: 'auto', minHeight: 60, resize: 'vertical' }} value={notes} onChange={e => setNotes(e.target.value)} />
        <button style={{ ...s.editCourseBtn, width: '100%', marginTop: 16, padding: '11px', background: 'var(--primary)', color: '#fff', border: 'none', fontSize: 14, opacity: saving ? 0.6 : 1 }}
          onClick={submit} disabled={saving}>{saving ? 'Saving…' : (isNew ? 'Add Stay' : 'Save Stay')}</button>
        {!isNew && (
          <button style={{ width: '100%', marginTop: 8, padding: '9px', background: 'none', border: 'none', color: 'var(--bad)', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}
            onClick={() => onDelete(stay)} disabled={saving}>Delete Stay</button>
        )}
      </div>
    </div>
  )
}

const ARRIVE_FIELDS = [
  { key: 'arrive_date', label: 'Date', type: 'date' },
  { key: 'arrive_time', label: 'Time', type: 'time' },
  { key: 'arrive_airport', label: 'Airport', type: 'text', placeholder: 'e.g. DTW' },
  { key: 'flight_number_in', label: 'Flight #', type: 'text', placeholder: 'e.g. AA 1234' },
]
const DEPART_FIELDS = [
  { key: 'depart_date', label: 'Date', type: 'date' },
  { key: 'depart_time', label: 'Time', type: 'time' },
  { key: 'depart_airport', label: 'Airport', type: 'text', placeholder: 'e.g. DTW' },
  { key: 'flight_number_out', label: 'Flight #', type: 'text', placeholder: 'e.g. AA 1234' },
]

const fl = {
  // HOME_CARD shell; keeps its navy header (player name + Driving toggle).
  card: { ...HOME_CARD, marginBottom: 14 },
  header: { background: 'var(--primary)', padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontSize: 15, fontWeight: 700, color: '#fff', letterSpacing: '-0.2px' },
  // Prominent bold label shown in the header when a person is driving.
  driving: { fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '0.5px' },
  drivingBtn: { fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '0.5px', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', padding: 0 },
  // Visible toggle button on the navy header (off state).
  toggleBtn: { fontSize: 11, fontWeight: 700, color: '#fff', background: 'rgba(255,255,255,0.18)', border: '1px solid rgba(255,255,255,0.45)', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' },
  // Read-only (non-editable) version of the toggle — clearly disabled: muted,
  // dashed border, not-allowed cursor, so it reads as "not editable" rather than
  // a clickable button that does nothing.
  toggleBtnDisabled: { fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.5)', background: 'transparent', border: '1px dashed rgba(255,255,255,0.35)', borderRadius: 6, padding: '4px 10px', cursor: 'not-allowed', fontFamily: 'inherit', whiteSpace: 'nowrap' },
  cols: { display: 'grid', gridTemplateColumns: '1fr 1px 1fr', background: '#fff' },
  col: { padding: '10px 12px' },
  divider: { background: 'var(--line)' },
  colHeader: { fontSize: 8, fontWeight: 600, letterSpacing: '1.5px', textTransform: 'uppercase', color: 'var(--primary)', marginBottom: 8 },
  colRow: { display: 'flex', flexDirection: 'column', marginBottom: 7 },
  label: { fontSize: 8, fontWeight: 600, letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--slate)', marginBottom: 2 },
  cellValue: { fontSize: 13, fontWeight: 600, color: 'var(--ink)' },
  placeholder: { fontSize: 12, fontWeight: 400, color: 'var(--slate)' },
  // All four field types share this box — same height, padding, border; no focus underline.
  // appearance:none stops mobile from giving date/time inputs an intrinsic (thin) width,
  // so they fill 100% and match the text inputs even when empty.
  input: { width: '100%', display: 'block', appearance: 'none', WebkitAppearance: 'none', border: '1px solid var(--line)', borderRadius: 5, background: 'var(--paper-2)', color: 'var(--ink)', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', outline: 'none', padding: '5px 7px', minHeight: 30, boxSizing: 'border-box', minWidth: 0, textAlign: 'left' },
}

function FlightField({ label, type = 'text', placeholder, value, canEdit, onSave, isLast }) {
  const rowStyle = { ...fl.colRow, ...(isLast ? { marginBottom: 0 } : null) }
  return (
    <div style={rowStyle}>
      <span style={fl.label}>{label}</span>
      {canEdit
        ? <input
            type={type}
            className="flight-field-input"
            defaultValue={value || ''} placeholder={placeholder}
            autoComplete="off" autoCorrect="off" autoCapitalize="characters" spellCheck={false}
            style={fl.input}
            onBlur={e => { const v = e.target.value.trim(); if (v !== (value || '')) onSave(v) }}
            onKeyDown={e => { if (e.key === 'Enter') e.target.blur() }}
          />
        : (value ? <span style={fl.cellValue}>{value}</span> : <span style={fl.placeholder}>—</span>)}
    </div>
  )
}

function FlightCard({ player, flight, canEdit, onPatch }) {
  const driving = !!flight?.is_driving
  const first = firstNameOf(player.name)

  // Driving: collapse the flight fields, show a bold "Driving" label. Editors can tap
  // it to switch back to entering flights.
  if (driving) {
    return (
      <div style={fl.card}>
        <div style={fl.header}>
          <span style={fl.name}>{first}</span>
          {canEdit
            ? <button style={fl.drivingBtn} title="Tap to add flights instead" onClick={() => onPatch({ is_driving: false })}>Driving</button>
            : <span style={fl.driving}>Driving</span>}
        </div>
      </div>
    )
  }

  return (
    <div style={fl.card}>
      <div style={fl.header}>
        <span style={fl.name}>{first}</span>
        {/* Driving toggle shows on every card. Editable (commissioner or own card)
            → a tappable button to mark driving; otherwise a real disabled button so
            it's clearly non-interactive (not a fake clickable badge). */}
        {canEdit
          ? <button style={fl.toggleBtn} onClick={() => onPatch({ is_driving: true })}>Driving</button>
          : <button style={fl.toggleBtnDisabled} disabled aria-disabled="true">Driving</button>}
      </div>
      <div style={fl.cols}>
        <div style={fl.col}>
          <div style={fl.colHeader}>Arrival</div>
          {ARRIVE_FIELDS.map((f, i) => (
            <FlightField key={f.key} label={f.label} type={f.type} placeholder={f.placeholder} value={flight?.[f.key]} canEdit={canEdit}
              isLast={i === ARRIVE_FIELDS.length - 1} onSave={v => onPatch({ [f.key]: v || null })} />
          ))}
        </div>
        <div style={fl.divider} />
        <div style={fl.col}>
          <div style={fl.colHeader}>Departure</div>
          {DEPART_FIELDS.map((f, i) => (
            <FlightField key={f.key} label={f.label} type={f.type} placeholder={f.placeholder} value={flight?.[f.key]} canEdit={canEdit}
              isLast={i === DEPART_FIELDS.length - 1} onSave={v => onPatch({ [f.key]: v || null })} />
          ))}
        </div>
      </div>
    </div>
  )
}

function firstNameOf(name) { return (name || '').trim().split(/\s+/)[0] || 'Player' }

function FlightsPage({ data, tripId, isCommissioner, currentUserId, onUpdate }) {
  if (!data) return <div style={s.muted}>Loading…</div>
  const { players, byPlayer } = data
  if (players.length === 0) return <div style={{ ...s.muted, textAlign: 'center', padding: '24px 12px' }}>No players on this trip yet.</div>

  async function patch(player, fields) {
    const existing = byPlayer[player.id] || {}
    const merged = {
      trip_id: tripId, trip_player_id: player.id,
      is_driving: existing.is_driving ?? false,
      arrive_date: existing.arrive_date ?? null, arrive_time: existing.arrive_time ?? null,
      arrive_airport: existing.arrive_airport ?? null, flight_number_in: existing.flight_number_in ?? null,
      depart_date: existing.depart_date ?? null, depart_time: existing.depart_time ?? null,
      depart_airport: existing.depart_airport ?? null, flight_number_out: existing.flight_number_out ?? null,
      ...fields,
    }
    onUpdate(player.id, fields) // optimistic
    await supabase.from('flights').upsert(merged, { onConflict: 'trip_id,trip_player_id' })
  }

  return (
    <>
      {players.map(p => {
        // Same permission pattern as PlayerCard (Players & Teams): commissioner
        // edits anyone; a member edits only their own card (matched by user_id OR
        // claimed_user_id). Previously this checked claimed_user_id only, which is
        // why the driving toggle worked on nobody's card except the current user's.
        const isOwnCard = !!currentUserId && (p.user_id === currentUserId || p.claimed_user_id === currentUserId)
        const canEdit = isCommissioner || isOwnCard
        return <FlightCard key={p.id} player={p} flight={byPlayer[p.id]} canEdit={canEdit} onPatch={fields => patch(p, fields)} />
      })}
    </>
  )
}

const DEFAULT_LOCAL_RULES = [
  'Lift, clean & place throughout',
  'Everything is a lateral hazard',
  'Divots are ground under repair',
  'Breakfast ball on the 1st tee. Use it or lose it',
]

// Local rules, stored per trip in trips.local_rules (JSONB array). Commissioners get
// editable rows + Add Rule + per-row delete + Save; everyone else sees them read-only
// with the same styling. Falls back to the defaults when nothing is saved yet.
function LocalRulesCard({ tripId, isCommissioner }) {
  const [rules, setRules] = useState(null)   // null = loading; the live/saved list
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  // Load once on mount (per trip) — not on every render.
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const { data, error } = await supabase.from('trips').select('local_rules').eq('id', tripId).maybeSingle()
      if (cancelled) return
      if (error) { console.error('[LocalRules] load failed:', error); setRules(DEFAULT_LOCAL_RULES); return }
      const stored = data?.local_rules
      setRules(Array.isArray(stored) ? stored : DEFAULT_LOCAL_RULES)
    })()
    return () => { cancelled = true }
  }, [tripId])

  // Write the full rules array to trips.local_rules. Returns true only if it persisted.
  async function persist(next) {
    const { error } = await supabase.from('trips').update({ local_rules: next }).eq('id', tripId)
    if (error) { console.error('[LocalRules] save failed:', error); return false }
    return true
  }

  // Add/delete write immediately and only update local state once the write succeeds.
  async function addRule() {
    const next = [...rules, '']
    if (await persist(next)) setRules(next)
  }
  async function deleteRule(i) {
    const next = rules.filter((_, j) => j !== i)
    if (await persist(next)) setRules(next)
  }
  // Text edits stay local while typing, then persist on blur.
  function editRule(i, text) {
    setRules(rs => rs.map((v, j) => (j === i ? text : v)))
  }
  async function blurSave() {
    if (rules) await persist(rules)
  }
  // Explicit Save: drop blank rows, persist, then leave edit mode.
  async function save() {
    setSaving(true)
    const cleaned = rules.map(r => r.trim()).filter(Boolean)
    const ok = await persist(cleaned)
    setSaving(false)
    if (!ok) return
    setRules(cleaned)
    setEditing(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  if (rules == null) return <Card title="Local Rules"><div style={s.muted}>Loading…</div></Card>

  // Read-only — non-commissioners, or commissioners who haven't tapped Edit.
  if (!isCommissioner || !editing) {
    return (
      <Card title="Local Rules">
        <RuleList rules={rules} />
        {isCommissioner && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
            <button onClick={() => setEditing(true)} style={s.editCourseBtn}>Edit</button>
            {saved && <span style={{ fontSize: 12, color: 'var(--ok)' }}>Saved</span>}
          </div>
        )}
      </Card>
    )
  }

  return (
    <Card title="Local Rules">
      {rules.map((rule, i) => (
        <div key={i} style={{ ...s.ruleRow, ...(i === rules.length - 1 ? { borderBottom: 'none' } : null) }}>
          <span style={s.dot} />
          <input
            value={rule} placeholder="Rule…"
            onChange={e => editRule(i, e.target.value)}
            onBlur={blurSave}
            style={{ flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent', fontSize: 13, lineHeight: 1.5, color: 'var(--ink)', fontFamily: 'inherit', padding: 0 }}
          />
          <button onClick={() => deleteRule(i)} aria-label="Remove rule"
            style={{ background: 'none', border: 'none', color: 'var(--slate)', cursor: 'pointer', padding: '0 0 0 6px', flexShrink: 0, lineHeight: 1, display: 'flex' }}><Icon name="close" size={14} /></button>
        </div>
      ))}
      <button onClick={addRule}
        style={{ background: 'none', border: 'none', color: 'var(--primary)', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', padding: '10px 0 0' }}>Add rule</button>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
        <button onClick={save} disabled={saving} style={pc.saveBtn}>{saving ? 'Saving…' : 'Save'}</button>
        <button onClick={() => setEditing(false)} style={{ background: 'transparent', border: 'none', color: 'var(--slate)', fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>Cancel</button>
      </div>
    </Card>
  )
}

const STANDARD_MATCH_RULES = [
  'Better ball match play: best net score per pair per hole',
  'Win a hole to go 1 up; a tied hole leaves the match score unchanged',
  'Handicap strokes applied to hole by stroke index',
  'A match is won once a team leads by more holes than remain. Each round scores as W, L or H',
]

// DRAFT — derived from liveMatchTally() in src/lib/scoring.js. Review wording
// before treating as official.
const POINTS_MATCH_RULES = [
  'Better ball: on each hole, each team’s best (lowest) net score counts',
  'Win a hole (lower best-ball net) to earn 1 point. A tied hole is halved: 0 points to either team',
  'Handicap strokes applied hole-by-hole by stroke index (net = gross minus strokes received)',
  'Points accumulate across every tournament round. Most total points at the end of the trip wins',
]

const PRINCE_OF_WALES_RULES = [
  'A trip-long team game, separate from the main tournament. Tournament rounds only; practice rounds don’t count',
  'Each team builds one composite scorecard: for every hole, take the best (lowest) score any teammate posted on that hole across the whole trip',
  'Holes are matched by position (hole 1, hole 2, …) across all rounds, whatever course was played',
  'Lowest 18-hole composite total wins; ties are possible',
  'A Gross and a Net composite are both kept. Toggle between them on the Prince of Wales tab',
]

const STABLEFORD_RULES = [
  'Every player scores points on each hole from their NET score (gross minus handicap strokes)',
  'Net double bogey or worse 0 · bogey 1 · par 2 · birdie 3 · eagle 4 · albatross 5',
  'Strokes come from each player\'s full course handicap with the trip allowance',
  'Most points wins, per round and for the whole trip',
  'Teams (if any): a team\'s score is the sum of every member\'s points',
]

const STROKE_PLAY_RULES = [
  'Every stroke counts; gross and net totals are both kept',
  'Net = gross minus handicap strokes from each player\'s full course handicap with the trip allowance',
  'Lowest net score to par wins, per round and for the whole trip',
  'Teams (if any): a team\'s score is the sum of every member\'s net score to par; lowest wins',
]

function RulesPage({ tripId, isCommissioner, tournamentFormat, tournamentOn = true, bonusGames }) {
  // Show ONLY the rules for the trip's actual format — hide the others entirely.
  // Legacy 'match_play' (and old "no tournament" 'stroke_play') fall through to
  // Points Match Play, as before.
  const isStandard = tournamentFormat === 'standard_match_play'
  const isStableford = tournamentFormat === 'stableford'
  const isStroke = tournamentFormat === 'stroke_play' && tournamentOn
  const key = isStandard ? 'standard_match_play' : isStableford ? 'stableford' : isStroke ? 'stroke_play' : 'points_match_play'
  const label = tournamentFormatLabel(key)
  const rules = { standard_match_play: STANDARD_MATCH_RULES, stableford: STABLEFORD_RULES, stroke_play: STROKE_PLAY_RULES }[key] || POINTS_MATCH_RULES
  const showPow = hasBonusGame({ bonus_games: bonusGames }, 'prince_of_wales')
  return (
    <>
      <LocalRulesCard tripId={tripId} isCommissioner={isCommissioner} />
      <Card title={`${label} Format`}>
        <RuleList rules={rules} />
      </Card>
      {showPow && (
        <Card title="Prince of Wales">
          <RuleList rules={PRINCE_OF_WALES_RULES} />
        </Card>
      )}
    </>
  )
}

// ── Commissioner Tools ────────────────────────────────────────────
// The team rows always exist (created with the trip), so this just edits their names.
// Read-only display (one row per team, coloured by index) with an Edit toggle; Save
// does a direct UPDATE by team id (blank clears the name back to null → "Team N") and
// returns to read-only.
// Expanded body of the "Team Names" disclosure: a name input per team + Save.
function TeamNamesBody({ teams, onSaved, onClose }) {
  const [names, setNames] = useState(() => teams.map(t => t.name || ''))
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => { setNames(teams.map(t => t.name || '')) }, [teams])

  async function save() {
    setSaving(true)
    // Direct UPDATE by row id — rows always exist. Blank input clears to null.
    const next = teams.map((t, i) => ({ ...t, name: (names[i] || '').trim() || null }))
    const results = await Promise.all(
      next.map(t => supabase.from('teams').update({ name: t.name }).eq('id', t.id)),
    )
    setSaving(false)
    if (results.some(r => r.error)) return
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
    onSaved(next)
    onClose?.() // collapse the row after a successful save
  }

  if (teams.length === 0) return <div style={s.muted}>No teams for this trip.</div>

  return (
    <>
      {teams.map((t, i) => (
        <div key={t.id}>
          <div style={rowUI.fieldLabel}>Team {t.team_index ?? i + 1} Name</div>
          <input
            style={rowUI.input}
            value={names[i] ?? ''}
            placeholder={`Team ${t.team_index ?? i + 1}`}
            onChange={e => setNames(n => n.map((v, j) => (j === i ? e.target.value : v)))}
          />
        </div>
      ))}
      <SaveLink onClick={save} saving={saving} saved={saved} />
    </>
  )
}

const ALLOWANCE_OPTIONS = [100, 95, 90, 85, 80, 75, 70, 65, 60, 55, 50] // descending

// Expanded body of the "Handicap Allowance" disclosure.
function AllowanceBody({ tripId, allowance, onUpdate, onClose }) {
  const [value, setValue] = useState(allowance ?? 100)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => { setValue(allowance ?? 100) }, [allowance])

  async function save() {
    setSaving(true)
    const { error } = await supabase.from('trips').update({ handicap_allowance: Number(value) }).eq('id', tripId)
    setSaving(false)
    if (!error) {
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
      if (onUpdate) onUpdate()
      onClose?.() // collapse the row after a successful save
    }
  }

  return (
    <>
      <div style={rowUI.fieldLabel}>Allowance</div>
      <select style={rowUI.input} value={String(value)} onChange={e => setValue(Number(e.target.value))}>
        {ALLOWANCE_OPTIONS.map(v => <option key={v} value={v}>{v}%</option>)}
      </select>
      <div style={rowUI.note}>
        The percentage of the handicap difference players receive. 100% is full allowance.
        Strokes are calculated on the fly from this setting.
      </div>
      <SaveLink onClick={save} saving={saving} saved={saved} />
    </>
  )
}

// Expanded body of the "Tournament Format" disclosure. The commissioner can switch
// the main format (trips.format) until the first score is entered on any round —
// after that it's locked so standings never change meaning mid-trip. Match play
// needs teams, so it can't be picked on a trip with none.
function FormatBody({ tripId, format, teamCount, onUpdate, onClose }) {
  const [value, setValue] = useState(format || 'standard_match_play')
  const [locked, setLocked] = useState(null) // null = checking
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const { data: rs } = await supabase.from('rounds').select('id').eq('trip_id', tripId)
      const ids = (rs || []).map(r => r.id)
      if (!ids.length) { if (!cancelled) setLocked(false); return }
      const { count, error } = await supabase.from('scores').select('round_id', { count: 'exact', head: true }).in('round_id', ids)
      if (!cancelled) setLocked(error ? true : (count || 0) > 0)
    })()
    return () => { cancelled = true }
  }, [tripId])

  const picked = MAIN_FORMATS.find(f => f.id === value)
  const needsTeams = picked && !picked.individual && teamCount === 0

  async function save() {
    setErr('')
    if (needsTeams) { setErr('Match play needs teams. Add teams first, or pick Stableford or Stroke Play.'); return }
    setSaving(true)
    const { error } = await supabase.from('trips').update({ format: value }).eq('id', tripId)
    setSaving(false)
    if (error) { setErr(`Save failed: ${error.message || 'unknown error'}`); return }
    setSaved(true); setTimeout(() => setSaved(false), 2000)
    onUpdate?.()
    onClose?.()
  }

  if (locked == null) return <div style={s.muted}>Checking…</div>
  if (locked) {
    return <div style={rowUI.note}>Scores have been entered, so the format is locked for this trip.</div>
  }
  return (
    <>
      <div style={rowUI.fieldLabel}>Format</div>
      <select style={rowUI.input} value={value} onChange={e => setValue(e.target.value)}>
        {MAIN_FORMATS.map(f => <option key={f.id} value={f.id}>{f.individual && teamCount > 0 ? `Team ${f.name}` : f.name}</option>)}
      </select>
      <div style={rowUI.note}>{picked?.desc} You can change this until the first score is entered.</div>
      <SaveLink onClick={save} saving={saving} saved={saved} error={err} />
    </>
  )
}

// Expanded body of the "Tournament Purse" disclosure: amount + Home-tab toggle.
function PurseBody({ tripId, purseAmount, showPurseOnHome, onUpdate, onClose }) {
  const [amount, setAmount] = useState(Number(purseAmount) > 0 ? String(purseAmount) : '')
  const [showHome, setShowHome] = useState(!!showPurseOnHome)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [err, setErr] = useState('')

  const num = amount === '' ? 0 : parseFloat(amount)
  const invalid = amount !== '' && (!Number.isFinite(num) || num < 0)

  async function save() {
    setErr('')
    if (invalid) { setErr('Purse amount must be a positive number'); return }
    setSaving(true)
    const { error } = await supabase.from('trips').update({ purse_amount: num }).eq('id', tripId)
    setSaving(false)
    if (error) { setErr(`Save failed: ${error.message || 'unknown error'}`); return }
    setSaved(true); setTimeout(() => setSaved(false), 2000)
    onUpdate?.()
    onClose?.() // collapse the row after a successful save (the Home-toggle stays open)
  }

  async function toggle() {
    const next = !showHome
    setShowHome(next) // optimistic
    setErr('')
    const { error } = await supabase.from('trips').update({ show_purse_on_home: next }).eq('id', tripId)
    if (error) { setShowHome(!next); setErr(`Update failed: ${error.message || 'unknown error'}`); return }
    onUpdate?.()
  }

  return (
    <>
      <div style={rowUI.fieldLabel}>Purse Amount</div>
      <div style={{ position: 'relative' }}>
        <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--slate)', fontSize: 14 }}>$</span>
        <input type="number" min="0" inputMode="decimal" placeholder="e.g., 640" value={amount}
          onChange={e => setAmount(e.target.value)} style={{ ...rowUI.input, paddingLeft: 24 }} />
      </div>
      <Toggle on={showHome} onClick={toggle} label="Show purse on Home tab" />
      <SaveLink onClick={save} saving={saving} saved={saved} error={err} />
    </>
  )
}

// "Invite Link" row: a "Copy link" button is always visible; the caret beside it
// expands the full join URL below.
// The trip's invite link — one builder for every place it's shown.
function inviteUrl(inviteToken) {
  return `https://thetripclubhouse.com/join/${inviteToken || ''}`
}

// Bottom danger action: soft-delete this trip (stays in Recently Deleted 30 days).
// Only before the trip starts (`locked` = isRosterLocked); after that it just says why.
function DeleteTripAction({ tripName, locked, onDelete }) {
  const [busy, setBusy] = useState(false)
  async function handle() {
    if (busy) return
    if (!window.confirm(`Delete "${tripName || 'this trip'}" for everyone on it? You can restore it for 30 days.`)) return
    setBusy(true)
    await onDelete?.()
    setBusy(false) // on success the drawer closes + routes away
  }
  if (locked) return <StripeDanger note="This trip has started, so it can't be deleted." />
  return (
    <StripeDanger note="Deletes this trip for everyone on it. It stays in Recently Deleted and can be restored for 30 days."
      label="Delete trip" busyLabel="Deleting…" onClick={handle} busy={busy} />
  )
}

// Commissioner Tools (redesign "1C", 2026-10-30): wizard-style grey stripes
// grouping The Trip / Players & Teams / The Game, with Fraunces + Inter.
// Each row expands in place to edit; Roster opens Players & Teams.
function CommissionerPage({ data, tripId, groupId, groupName, tripName, tripStartDate, tripEndDate, rosterLocked = true, onDatesChanged, onNameChanged, onOpenPlayers, onTeamCountChanged, handicapAllowance, tournamentFormat, tournamentOn, purseAmount, showPurseOnHome, inviteToken, onTeamsSaved, onTripUpdate, onDeleteTrip }) {
  if (!data) return <div style={s.muted}>Loading…</div>
  const teams = data.teams || []
  const joined = data.joinedCount ?? 0
  const total = data.playerCount ?? 0
  const days = daysInRange(tripStartDate, tripEndDate).length
  const purseSet = Number(purseAmount) > 0
  return (
    <StripePage intro="Everything about the trip, in one place. Tap a row to change it.">
      <StripeSection title="The trip">
        <StripeRow label="Trip name" value={tripName || '—'}>
          {({ close }) => <TripNameBody tripId={tripId} name={tripName} onSaved={onNameChanged} onClose={close} />}
        </StripeRow>
        {/* Group (under Trip name, above Dates — Owen 2026-11-05): move this trip into another of your groups (migration 20260682).
            The page reloads after a move so every screen picks up the new group. */}
        <StripeRow label="Group" value={groupName || '—'}>
          {() => <TripGroupBody tripId={tripId} tripName={tripName} groupId={groupId} groupName={groupName} onMoved={() => window.location.reload()} />}
        </StripeRow>
        <StripeRow label="Dates" value={fmtDatesShort(tripStartDate, tripEndDate)} detail={days ? `${days} day${days === 1 ? '' : 's'}` : null}>
          {({ close }) => <TripDatesBody tripId={tripId} startDate={tripStartDate} endDate={tripEndDate} onSaved={onDatesChanged} onClose={close} />}
        </StripeRow>
      </StripeSection>

      <StripeSection title="Players & teams" detail={total ? `${joined} of ${total} joined` : null}>
        <StripeRow label="Roster" value={`${total} player${total === 1 ? '' : 's'}`} detail="Players & Teams" onClick={onOpenPlayers} />
        {teams.length > 0 && (
          <StripeRow label="Number of teams" value={`${teams.length} teams`}>
            {({ close }) => <TeamCountBody tripId={tripId} teams={teams} onSaved={onTeamCountChanged} onClose={close} />}
          </StripeRow>
        )}
        {teams.length > 0 && (
          <StripeRow label="Team names" value={teams.map(getTeamDisplayName).join(' vs ')}>
            {({ close }) => <TeamNamesBody teams={teams} onSaved={onTeamsSaved} onClose={close} />}
          </StripeRow>
        )}
        <StripeInviteRow url={inviteUrl(inviteToken)} />
      </StripeSection>

      <StripeSection title="The game">
        {tournamentOn && (
          <StripeRow label="Format" value={tournamentFormatLabel(tournamentFormat)}>
            {({ close }) => <FormatBody tripId={tripId} format={tournamentFormat} teamCount={teams.length} onUpdate={onTripUpdate} onClose={close} />}
          </StripeRow>
        )}
        <StripeRow label="Handicap allowance" value={`${handicapAllowance ?? 100}%`}>
          {({ close }) => <AllowanceBody tripId={tripId} allowance={handicapAllowance} onUpdate={onTripUpdate} onClose={close} />}
        </StripeRow>
        <StripeRow label="Purse" value={purseSet ? `$${formatMoney(Number(purseAmount))}` : 'Not set'} detail={showPurseOnHome ? 'Shown on Home' : 'Hidden on Home'}>
          {({ close }) => <PurseBody tripId={tripId} purseAmount={purseAmount} showPurseOnHome={showPurseOnHome} onUpdate={onTripUpdate} onClose={close} />}
        </StripeRow>
      </StripeSection>

      <DeleteTripAction tripName={tripName} locked={rosterLocked} onDelete={onDeleteTrip} />
    </StripePage>
  )
}

function ArchivesPage({ data }) {
  if (!data) return <div style={s.muted}>Loading…</div>
  if (data.length === 0) {
    return <div style={{ ...s.muted, textAlign: 'center', padding: '24px 12px' }}>No past trips yet. Check back after your first trip wraps up.</div>
  }
  return data.map(t => (
    <LegacyCard key={t.id} title={t.name}>
      <InfoRow label="Dates" value={fmtRange(t.start_date, t.end_date)} />
      <InfoRow label="Location" value={t.location || '—'} />
      <InfoRow label="Winner" value={t.winner_name || '—'} last />
    </LegacyCard>
  ))
}

function AppInfoPage() {
  return (
    <>
      <Card title="Add to Home Screen">
        <div style={s.introText}>Install Trip Clubhouse on your home screen for the best experience.</div>
        <Expandable title="iPhone Instructions" sub="Safari · 4 steps" steps={[
          'Open this page in Safari',
          'Tap the Share button (box with arrow) at the bottom of the screen',
          'Scroll down and tap "Add to Home Screen"',
          'Tap Add. The app icon will appear on your home screen',
        ]} />
        <Expandable title="Android Instructions" sub="Chrome · 3 steps" steps={[
          'Open this page in Chrome',
          'Tap the three-dot menu (⋮) at the top right',
          'Tap "Add to Home Screen" and confirm',
        ]} />
      </Card>

      <Card title="Troubleshooting">
        <div style={s.introText}>If something looks wrong, clearing your cache usually fixes it.</div>
        <Expandable title="Clear Safari Cache" sub="iPhone · 4 steps" steps={[
          'Open the Settings app',
          'Scroll down and tap "Safari"',
          'Tap "Clear History and Website Data"',
          'Confirm, then reopen Trip Clubhouse',
        ]} />
        <Expandable title="Clear Chrome Cache" sub="Android · 3 steps" steps={[
          'In Chrome, tap the three-dot menu (⋮)',
          'Go to Settings → Privacy → Clear browsing data',
          'Select "Cached images and files" and tap Clear',
        ]} />
      </Card>

      <Card title="About">
        <InfoRow label="App" value="Trip Clubhouse" />
        <InfoRow label="Built by" value="Owen Chamberlin" />
        <InfoRow label="Version" value="v2026.1" last />
        <div style={{ fontSize: '12px', color: 'var(--slate)', textAlign: 'center', marginTop: '12px' }}>
          © 2026 The Trip Clubhouse. All rights reserved.
        </div>
      </Card>
    </>
  )
}

// ── Trip switcher ─────────────────────────────────────────────────
const MD_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function mdTodayIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function mdParseIso(iso) {
  if (!iso) return null
  const d = new Date(iso + 'T00:00:00')
  return isNaN(d) ? null : d
}
// Short right-column date, e.g. "Sep 8–11", "Apr 14–17, '27" (year only when not
// the current year), "Mar '26" when only a month is meaningful.
function fmtLedgerDate(startIso, endIso) {
  const s = mdParseIso(startIso), e = mdParseIso(endIso)
  const thisYear = new Date().getFullYear()
  const yr = y => `'${String(y).slice(-2)}`
  if (s && e) {
    const sameMonth = s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()
    const head = sameMonth
      ? `${MD_MONTHS[s.getMonth()]} ${s.getDate()}–${e.getDate()}`
      : `${MD_MONTHS[s.getMonth()]} ${s.getDate()}–${MD_MONTHS[e.getMonth()]} ${e.getDate()}`
    return e.getFullYear() === thisYear ? head : `${head}, ${yr(e.getFullYear())}`
  }
  const d = s || e
  if (!d) return 'Dates TBD'
  return d.getFullYear() === thisYear ? `${MD_MONTHS[d.getMonth()]} ${d.getDate()}` : `${MD_MONTHS[d.getMonth()]} ${yr(d.getFullYear())}`
}

const sw = {
  // The SecondaryPage frame already shows the "Switch Trip" title; this is just
  // the ledger's "N trips · viewing X" subtitle beneath it.
  subtitle: { fontSize: 13, color: 'var(--slate)', padding: '2px 16px 10px' },
  sectionHeader: { fontSize: 11, fontWeight: 600, letterSpacing: 1, textTransform: 'uppercase', color: 'var(--slate)', padding: '14px 16px 4px' },
  deletedLabel: { fontSize: 11, fontWeight: 600, letterSpacing: 1, textTransform: 'uppercase', color: 'var(--slate)' },
  row: { display: 'flex', alignItems: 'flex-start', gap: 10, width: '100%', textAlign: 'left', padding: '11px 16px', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit' },
  rowDivider: { borderBottom: '1px solid var(--paper-2)' },
  dot: { width: 9, height: 9, borderRadius: '50%', flexShrink: 0, marginTop: 5 },
  dotCurrent: { background: 'var(--ok)' },
  left: { minWidth: 0, flex: 1 },
  name: { display: 'block', fontSize: 15, fontWeight: 700, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  loc: { display: 'block', fontSize: 12.5, color: 'var(--slate)', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  right: { textAlign: 'right', flexShrink: 0, paddingLeft: 8 },
  dates: { display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--slate)', fontVariantNumeric: 'tabular-nums' },
  golfers: { display: 'block', fontSize: 12, color: 'var(--slate)', marginTop: 1, fontVariantNumeric: 'tabular-nums' },
  empty: { padding: '6px 16px 10px', fontSize: 13, color: 'var(--slate)', fontStyle: 'italic' },
  loading: { padding: '16px', fontSize: 13, color: 'var(--slate)', fontStyle: 'italic' },
  createBtn: { display: 'block', width: 'calc(100% - 32px)', margin: '18px 16px', padding: '13px', borderRadius: 8, border: 'none', background: 'var(--primary)', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' },
  // Recently Deleted — set off from the trip groups by a heavier top border.
  deletedWrap: { borderTop: '3px solid var(--line)', marginTop: 14 },
  deletedHeaderBtn: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', padding: '14px 16px 4px' },
  caret: { transition: 'transform 0.2s ease', color: 'var(--slate)', display: 'flex', flexShrink: 0 },
  deletedInner: { overflow: 'hidden', transition: 'height 0.24s ease' },
  deletedRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '9px 16px' },
  deletedName: { fontSize: 14.5, color: 'var(--mist)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 },
  restoreBtn: { background: 'none', border: 'none', color: 'var(--primary)', fontSize: 13.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', flexShrink: 0, padding: '2px 4px' },
  deletedNote: { fontSize: 12, color: 'var(--slate)', padding: '4px 16px 14px' },
}

function CaretIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  )
}

// Swipeable trip row — shared component (also used on the Clubhouse page). The
// swipe only opens a notice (tripListRemoveNotice); nothing is deleted from a list.
function SwipeRow({ deleteLabel, divider, onPick, onDelete, children }) {
  const rowStyle = { ...sw.row, ...(divider ? sw.rowDivider : null) }
  return (
    <SwipeDeleteRow canDelete deleteLabel={deleteLabel} rowStyle={rowStyle} outerStyle={divider ? sw.rowDivider : undefined}
      coverBg="var(--stone)" onPick={onPick} onDelete={onDelete}>
      {children}
    </SwipeDeleteRow>
  )
}

// Collapsible "Recently Deleted" block. Renders NOTHING when there are no deleted
// trips. Collapsed by default; animates its height open/closed and rotates the
// caret. The toggle is a real button (aria-expanded, keyboard-operable).
function RecentlyDeleted({ trips, onRestore }) {
  const [open, setOpen] = useState(false)
  const [height, setHeight] = useState(0)
  const innerRef = useRef(null)

  // Measure content so height animates to an explicit px value (auto can't tween).
  useEffect(() => {
    if (!open) { setHeight(0); return }
    const el = innerRef.current
    if (el) setHeight(el.scrollHeight)
  }, [open, trips])

  if (!trips || trips.length === 0) return null // empty ≠ collapsed: show nothing at all

  return (
    <div style={sw.deletedWrap}>
      <button style={sw.deletedHeaderBtn} onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <span style={sw.deletedLabel}>Recently Deleted</span>
        <span style={{ ...sw.caret, transform: open ? 'rotate(180deg)' : 'rotate(0deg)' }}><CaretIcon /></span>
      </button>
      <div style={{ ...sw.deletedInner, height }} aria-hidden={!open}>
        <div ref={innerRef}>
          {trips.map(t => (
            <div key={t.id} style={sw.deletedRow}>
              <span style={sw.deletedName}>{t.name || 'Untitled Trip'}</span>
              {t.canRestore
                ? <button style={sw.restoreBtn} onClick={() => onRestore(t.id)}>Restore</button>
                : <span style={{ fontSize: 12, color: 'var(--slate)' }}>Commissioner can restore</span>}
            </div>
          ))}
          <div style={sw.deletedNote}>Permanently deleted after 30 days.</div>
        </div>
      </div>
    </div>
  )
}

// Season-ledger Switch Trip screen: the user's trips grouped into This Trip /
// Upcoming / Past (name + location left, date + golfer count right), plus a
// collapsible Recently Deleted section for soft-deleted trips restorable within
// 30 days. Trip names/dates/locations/counts all come from the live trip data.
function TripSwitcherPage({ userId, currentTripId, unreadTripIds = new Set(), onPick, onCreate, onRestore }) {
  const [rows, setRows] = useState(null)       // active trips — null = loading
  const [deleted, setDeleted] = useState([])   // soft-deleted, restorable (<30d)
  const [notice, setNotice] = useState(null) // { title, body, canOpen, trip } from a row swipe
  const mountedRef = useRef(true)
  useEffect(() => () => { mountedRef.current = false }, [])

  // Fetch + build the whole list (active groups + Recently Deleted). Reused for
  // the initial load AND after a restore/delete so the This Trip/Upcoming/Past
  // list reflects the change immediately, without a page refresh.
  const load = useCallback(async () => {
    const { rows: list, deleted: gone } = await loadMyTrips(supabase, userId, { currentTripId })
    if (!mountedRef.current) return
    setRows(list)
    setDeleted(gone)
  }, [userId, currentTripId])

  useEffect(() => { load() }, [load])

  const today = mdTodayIso()
  const all = rows || []
  const current = all.find(t => t.id === currentTripId) || null
  const upcoming = all
    .filter(t => t.id !== currentTripId && (!t.end_date || t.end_date >= today))
    .sort((a, b) => (a.start_date || '').localeCompare(b.start_date || ''))
  const past = all
    .filter(t => t.id !== currentTripId && t.end_date && t.end_date < today)
    .sort((a, b) => (b.start_date || '').localeCompare(a.start_date || ''))

  // Restore a soft-deleted trip: drop it from Recently Deleted immediately, run the
  // real restore, then reload so it reappears in This Trip/Upcoming/Past — with its
  // full dates/location/golfers — without needing a page refresh.
  async function handleRestore(id) {
    setDeleted(d => d.filter(t => t.id !== id))
    await onRestore?.(id)
    load()
  }

  // A group's rows share a hairline divider between them, but not after the last.
  const Group = (label, list) => {
    if (!list.length) return null
    return (
      <>
        <div style={sw.sectionHeader}>{label}</div>
        {list.map((t, i) => {
          const isCurrent = t.id === currentTripId
          return (
            <SwipeRow key={t.id} deleteLabel={t.isCommissioner ? 'Delete trip' : 'Leave trip'} divider={i < list.length - 1}
              onPick={() => onPick(t.id)} onDelete={() => setNotice({ trip: t, ...tripListRemoveNotice(t) })}>
              {isCurrent && <span style={{ ...sw.dot, ...sw.dotCurrent }} />}
              <span style={sw.left}>
                <span style={sw.name}>
                  {t.name || 'Untitled Trip'}
                  {unreadTripIds.has(t.id) && (
                    <span aria-label="Unread messages" style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: 'var(--bad)', marginLeft: 7, verticalAlign: 'middle' }} />
                  )}
                </span>
                {t.location && <span style={sw.loc}>{t.location}</span>}
              </span>
              <span style={sw.right}>
                <span style={sw.dates}>{fmtLedgerDate(t.start_date, t.end_date)}</span>
                <span style={sw.golfers}>{t.golfers} golfer{t.golfers === 1 ? '' : 's'}</span>
              </span>
            </SwipeRow>
          )
        })}
      </>
    )
  }

  const tripCount = all.length
  const viewing = current?.name || null

  return (
    <div style={{ paddingBottom: 8 }}>
      {rows == null ? (
        <div style={sw.loading}>Loading trips…</div>
      ) : (
        <>
          <div style={sw.subtitle}>
            {tripCount} trip{tripCount === 1 ? '' : 's'}{viewing ? ` · viewing ${viewing}` : ''}
          </div>
          {Group('This Trip', current ? [current] : [])}
          {Group('Upcoming', upcoming)}
          {Group('Past', past)}
          {!tripCount && <div style={sw.empty}>No trips yet</div>}
          <RecentlyDeleted trips={deleted} onRestore={handleRestore} />
        </>
      )}
      <button style={sw.createBtn} onClick={onCreate}>+ Create New Trip</button>

      {notice && (
        <div style={s.modalOverlay} onClick={() => setNotice(null)}>
          <div style={{ ...s.modalSheet, maxWidth: 360 }} onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--ink)', marginBottom: 8 }}>{notice.title}</div>
            <div style={{ fontSize: 13.5, color: 'var(--ink-2)', lineHeight: 1.5 }}>{notice.body}</div>
            <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
              {notice.canOpen && (
                <button onClick={() => { const id = notice.trip.id; setNotice(null); onPick(id) }} style={{ flex: 1, padding: '11px', borderRadius: 8, border: 'none', background: 'var(--ink)', color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>Open trip</button>
              )}
              <button onClick={() => setNotice(null)} style={{ flex: 1, padding: '11px', borderRadius: 8, border: '1px solid var(--line)', background: '#fff', color: 'var(--ink-2)', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>{notice.canOpen ? 'Cancel' : 'OK'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// "Leave trip" — quiet red link at the bottom of the menu. Players only, and only
// before the trip starts (leaveTripBlockReason); otherwise it isn't shown. Their
// spot becomes Player TBD (same as a commissioner removing them) and the trip
// drops off their list.
function LeaveTripAction({ tripId, tripName, groupId, userId, isCommissioner, rosterLocked, onLeft }) {
  const [mine, setMine] = useState(null)    // { tripId, row }: this user's trip_players row
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const allowed = !leaveTripBlockReason({ isCommissioner, rosterLocked })

  useEffect(() => {
    if (!allowed || !tripId || !userId) return
    let alive = true
    supabase.from('trip_players').select('id, user_id, claimed_user_id')
      .eq('trip_id', tripId).or(`user_id.eq.${userId},claimed_user_id.eq.${userId}`).limit(1)
      .then(({ data }) => { if (alive) setMine({ tripId, row: data?.[0] || null }) })
    return () => { alive = false }
  }, [allowed, tripId, userId])

  const me = mine?.tripId === tripId ? mine.row : null
  if (!allowed || !me) return null

  async function leave() {
    setBusy(true); setErr('')
    const { error } = await leaveTrip(supabase, { player: me, groupId, isCommissioner, rosterLocked })
    setBusy(false)
    if (error) { setErr(error.message || 'Could not leave. Please try again.'); return }
    setConfirm(false)
    onLeft?.()
  }

  return (
    <>
      <button onClick={() => setConfirm(true)}
        style={{ display: 'block', margin: '6px auto 0', background: 'none', border: 'none', color: 'var(--bad)', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', padding: '8px 12px' }}>
        Leave trip
      </button>
      {confirm && createPortal(
        <div style={s.modalOverlay} onClick={() => !busy && setConfirm(false)}>
          <div style={{ ...s.modalSheet, maxWidth: 360 }} onClick={e => e.stopPropagation()} role="dialog" aria-modal="true">
            <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--ink)', marginBottom: 8 }}>Leave {tripName || 'this trip'}?</div>
            <div style={{ fontSize: 13.5, color: 'var(--ink-2)', lineHeight: 1.5 }}>
              Your spot becomes {PLACEHOLDER_LABEL} so the commissioner can fill it, and the trip comes off your list. To come back you'll need a new invite.
            </div>
            {err && <div style={{ fontSize: 13, color: 'var(--bad)', marginTop: 10 }}>{err}</div>}
            <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
              <button onClick={leave} disabled={busy} style={{ flex: 1, padding: '11px', borderRadius: 8, border: 'none', background: 'var(--bad)', color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>{busy ? 'Leaving…' : 'Leave trip'}</button>
              <button onClick={() => setConfirm(false)} disabled={busy} style={{ flex: 1, padding: '11px', borderRadius: 8, border: '1px solid var(--line)', background: '#fff', color: 'var(--ink-2)', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>Cancel</button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}

// ── main component ────────────────────────────────────────────────
export default function MenuDrawer({
  open, onClose,
  tripId, groupId, groupName, tripName, tripStartDate, tripEndDate,
  inviteToken, isCommissioner, readOnly = false, rosterLocked = true, currentUserId, handicapAllowance, tournamentFormat, tournamentOn = true, bonusGames, purseAmount, showPurseOnHome, onTripUpdate, onRoundsChanged, onTeamsChanged, initialPage = null,
}) {
  const navigate = useNavigate()
  const { user } = useAuth()
  const photo = useAvatarPicker()
  const goToProfile = () => { onClose(); navigate('/profile', { state: { from: '/dashboard' } }) }
  // First name for the drawer header; falls back to the email's local part.
  const firstName = ((user?.user_metadata?.display_name || '').trim().split(/\s+/)[0]) || (user?.email || '').split('@')[0]
  const { activeTripId, switchTrip, restoreTrip, softDeleteTrip, unreadTripIds, patchTrip, fetchUserGroups } = useGroup()
  // "Trips" row red dot: any trip OTHER than the active one has unread trash-talk.
  const otherTripUnread = [...unreadTripIds].some(id => id !== activeTripId)
  const [page, setPage] = useState(null)
  const [playersData, setPlayersData] = useState(null)
  const [commissionerData, setCommissionerData] = useState(null)
  const [coursesData, setCoursesData] = useState(null)
  const [scoredRounds, setScoredRounds] = useState(() => new Set()) // round_ids that have any score
  const [archivesData, setArchivesData] = useState(null)
  const [flightsData, setFlightsData] = useState(null)
  const [editRound, setEditRound] = useState(null)
  const [savingCourse, setSavingCourse] = useState(false)
  const [editName, setEditName] = useState(null) // round whose name is being edited (pencil)
  const [savingName, setSavingName] = useState(false)
  const [courseFlow, setCourseFlow] = useState(null) // null | 'scan' (photo) | 'edit' (correct saved data) — inside the Edit Course modal
  // Reset the flow whenever the Edit Course modal opens/closes/switches round.
  useEffect(() => { setCourseFlow(null) }, [editRound])
  const [editMeal, setEditMeal] = useState(null) // meal row (edit) or { day, __new } (add)
  const [savingMeal, setSavingMeal] = useState(false)
  const [editStay, setEditStay] = useState(null) // stay row (edit) or { __new } (add)
  const [savingStay, setSavingStay] = useState(false)

  // On open, jump to the requested deep-link page (e.g. 'app-info' from the
  // Getting Started tip) or the drawer root; reset to root whenever it closes.
  useEffect(() => { setPage(open ? (initialPage ?? null) : null) }, [open, initialPage])

  // Mobile swipe-back / browser back should close the drawer instead of leaving the
  // site. While open, push a history entry; a back gesture pops it and we close the
  // drawer. When the drawer is closed by button/overlay instead, pop our entry to keep
  // the history stack clean. onClose is read via a ref so this only runs on open changes.
  const onCloseRef = useRef(onClose)
  useEffect(() => { onCloseRef.current = onClose }, [onClose])

  // Bumped on background→resume to rebuild the two realtime channels below (they
  // stall silently while the PWA is suspended). Data itself reloads when a page is
  // (re)opened via the [open, page] effect, so this just restores live delivery.
  const [resumeTick, setResumeTick] = useState(0)
  useResumeRefetch(() => setResumeTick(t => t + 1))
  useEffect(() => {
    if (!open) return
    window.history.pushState({ drawerOpen: true }, '')

    function onPopState() {
      // Our entry was already popped by the back gesture — just close the drawer.
      onCloseRef.current()
    }
    window.addEventListener('popstate', onPopState)

    return () => {
      window.removeEventListener('popstate', onPopState)
      // Closed via button/overlay (not back): our pushed entry is still on the stack.
      if (window.history.state && window.history.state.drawerOpen) window.history.back()
    }
  }, [open])

  // Lock body scroll while the drawer or a page is showing.
  useEffect(() => {
    const active = open || page
    if (active) {
      const prev = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => { document.body.style.overflow = prev }
    }
  }, [open, page])

  // While the Courses page is open, recompute scored rounds in real time as
  // scores are added/removed.
  useEffect(() => {
    if (page !== 'courses' || !coursesData) return
    const roundIds = coursesData.roundIds || []
    if (roundIds.length === 0) return

    async function refreshScoredRounds() {
      const { data } = await supabase.from('scores').select('round_id').in('round_id', roundIds)
      setScoredRounds(new Set((data || []).map(s => s.round_id)))
    }

    // Refresh once on (re)subscribe so a resume also catches up missed scores.
    refreshScoredRounds()
    const ch = supabase
      .channel(uniqueChannelName(`courses-lock-${tripId}`))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'scores', filter: `round_id=in.(${roundIds.join(',')})` }, () => { refreshScoredRounds() })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [page, coursesData, tripId, resumeTick])

  // Live HI propagation: when a player's handicap_index changes, update it in
  // place so every course card's course handicaps recalculate (HI is never
  // stored as a derived value). This subscription is ALWAYS active (not gated on
  // the open page) because HI is edited on the Players page while the Courses
  // data is cached — gating it on page === 'courses' missed those edits.
  useEffect(() => {
    if (!tripId) return
    const ch = supabase
      .channel(uniqueChannelName(`trip-players-hi-${tripId}`))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'trip_players', filter: `trip_id=eq.${tripId}` }, payload => {
        const id = payload.new?.id
        const hi = payload.new?.handicap_index
        console.log('[MenuDrawer] trip_players HI realtime update', id, '→', hi)
        if (!id) return
        const patch = list => list.map(p => (p.id === id ? { ...p, handicap_index: hi } : p))
        setCoursesData(prev => prev ? { ...prev, players: patch(prev.players) } : prev)
        setPlayersData(prev => prev ? { ...prev, players: patch(prev.players) } : prev)
      })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [tripId, resumeTick])

  // Fetch (or re-fetch) everything the Schedule & Courses page needs and set it
  // in one shot. Callers use this both for the initial lazy-load AND for
  // post-mutation refreshes — swapping the data object in place (rather than
  // nulling coursesData first) keeps the list mounted so the scroll position
  // never jumps to the top after adding a round, saving a course, etc.
  const loadCoursesData = useCallback(async () => {
    const { data: roundData } = await supabase.from('rounds').select('*').eq('trip_id', tripId).order('date').order('round_number')
    const roundList = sortRoundsByTee(roundData || [])
    const roundIds = roundList.map(r => r.id)
    const [tpRes, pairRes, tripRes, staysRes, mealsRes] = await Promise.all([
      supabase.from('trip_players').select('id, first_name, last_name, guest_name, handicap_index').eq('trip_id', tripId),
      roundIds.length ? supabase.from('pairings').select('id, round_id, pairing_number').in('round_id', roundIds) : Promise.resolve({ data: [] }),
      supabase.from('trips').select('schedule').eq('id', tripId).maybeSingle(),
      supabase.from('stays').select('*').eq('trip_id', tripId).order('check_in'),
      supabase.from('meals').select('*').eq('trip_id', tripId).order('day'),
    ])
    const pairings = pairRes.data || []
    const pairIds = pairings.map(p => p.id)
    let pp = []
    if (pairIds.length) {
      const r = await supabase.from('pairing_players').select('pairing_id, trip_player_id, team_slot').in('pairing_id', pairIds)
      pp = r.data || []
    }
    const roundOfPairing = {}; pairings.forEach(p => { roundOfPairing[p.id] = p.round_id })
    const playersByRound = {} // roundId -> Set(trip_player_id)
    pp.forEach(x => { const rid = roundOfPairing[x.pairing_id]; if (rid) (playersByRound[rid] ??= new Set()).add(x.trip_player_id) })
    // Pairing groups per round (for the post-round, dots-matching strokes recap):
    // roundId -> [{ pairingNumber, players: [trip_player_id] }], players in slot order.
    const pairingsByRound = {}
    const pairingById = {}
    pairings.forEach(p => {
      const grp = { pairingNumber: p.pairing_number, players: [] }
      pairingById[p.id] = grp
      ;(pairingsByRound[p.round_id] ??= []).push(grp)
    })
    pp.forEach(x => { const grp = pairingById[x.pairing_id]; if (grp) grp.players.push({ id: x.trip_player_id, slot: x.team_slot ?? 99 }) })
    Object.values(pairingsByRound).forEach(list => {
      list.sort((a, b) => (a.pairingNumber ?? 0) - (b.pairingNumber ?? 0))
      list.forEach(grp => { grp.players.sort((a, b) => a.slot - b.slot); grp.players = grp.players.map(pl => pl.id) })
    })
    // Per-player tee selections: `${roundId}:${tpId}` -> player_rounds row.
    const playerRounds = {}
    if (roundIds.length) {
      const { data: prRows } = await supabase.from('player_rounds')
        .select('trip_player_id, round_id, tee_name, slope, rating, par').in('round_id', roundIds)
      ;(prRows || []).forEach(pr => { playerRounds[`${pr.round_id}:${pr.trip_player_id}`] = pr })
    }
    const players = (tpRes.data || []).map(tp => ({ ...tp, name: [tp.first_name, tp.last_name].filter(Boolean).join(' ') || tp.guest_name || 'Player' }))

    // Rounds grouped by date, and the day-type for every empty day.
    const roundsByDate = {}
    roundList.forEach(r => { (roundsByDate[r.date] ??= []).push(r) })
    const scheduleByDate = {}
    ;(tripRes.data?.schedule || []).forEach(d => { if (d && d.date) scheduleByDate[d.date] = d.type })

    // Meals grouped by day, each day's list sorted chronologically by time.
    const stays = staysRes.data || []
    const mealsByDate = {}
    ;(mealsRes.data || []).forEach(m => { if (m.day) (mealsByDate[m.day] ??= []).push(m) })
    Object.values(mealsByDate).forEach(list => list.sort((a, b) => parseTeeTimeToMinutes(a.meal_time) - parseTeeTimeToMinutes(b.meal_time)))

    // Every day in the trip range, plus any round or meal date outside it.
    let days = daysInRange(tripStartDate, tripEndDate)
    const dateSet = new Set(days)
    Object.keys(roundsByDate).forEach(d => { if (d) dateSet.add(d) })
    Object.keys(mealsByDate).forEach(d => { if (d) dateSet.add(d) })
    days = [...dateSet].sort()

    // A round is locked if it has any score (else it locks once its date passes).
    // The same read also builds per-player hole coverage, so completion can be judged
    // with the round's OWN hole count (scheduleRoundState) — no extra/RLS-bypassing query.
    let scored = new Set()
    const holesByRoundPlayer = {} // `${roundId}:${tpId}` -> Set(hole_number)
    if (roundIds.length) {
      const { data: sc } = await supabase.from('scores').select('round_id, trip_player_id, hole_number').in('round_id', roundIds)
      ;(sc || []).forEach(s => {
        scored.add(s.round_id)
        ;(holesByRoundPlayer[`${s.round_id}:${s.trip_player_id}`] ??= new Set()).add(s.hole_number)
      })
    }
    const holeCountByRound = {}
    roundList.forEach(r => { holeCountByRound[r.id] = roundHoleCount(r) })
    setScoredRounds(scored)
    setCoursesData({ days, roundsByDate, scheduleByDate, players, playersByRound, pairingsByRound, holesByRoundPlayer, holeCountByRound, playerRounds, roundIds, stays, mealsByDate })
  }, [tripId, tripStartDate, tripEndDate])

  // Lazy-load data per page.
  useEffect(() => {
    let cancelled = false
    if (page === 'players' && !playersData) {
      (async () => {
        const [tpRes, teamsRes, adminRes] = await Promise.all([
          supabase.from('trip_players')
            .select('id, trip_id, user_id, claimed_user_id, guest_name, first_name, last_name, email, phone, handicap_index, team_id, is_claimed, is_captain')
            .eq('trip_id', tripId).order('last_name'),
          // Ordered by team_index; includes color_index for the team-pill colours.
          supabase.from('teams').select('id, name, team_index, color_index').eq('trip_id', tripId).order('team_index'),
          supabase.from('trip_commissioners').select('user_id').eq('trip_id', tripId),
        ])
        // This trip's commissioners (per trip, not the group admin); flag whichever player record they own/claimed.
        const adminIds = new Set((adminRes.data || []).map(m => m.user_id))
        const tps = (tpRes.data || []).map(tp => ({
          ...tp,
          name: [tp.first_name, tp.last_name].filter(Boolean).join(' ') || tp.guest_name || (isPlaceholderPlayer(tp) ? PLACEHOLDER_LABEL : 'Unnamed Player'),
          is_commissioner: adminIds.has(tp.user_id) || adminIds.has(tp.claimed_user_id),
        }))
        // Profile photos for players with a linked account. Best-effort: on any
        // error everyone just shows initials.
        const accountIds = [...new Set(tps.flatMap(playerAccountIds))]
        let photoRows = []
        if (accountIds.length) {
          const { data, error } = await supabase.from('profiles').select('id, avatar_url').in('id', accountIds)
          if (error) console.warn('[MenuDrawer] player photos not loaded:', error.message)
          else photoRows = data || []
        }
        if (!cancelled) setPlayersData({ players: attachAvatars(tps, photoRows), teams: teamsRes.data || [] })
      })()
    }
    if (page === 'commissioner' && !commissionerData) {
      (async () => {
        // Ordered by team_index; includes color_index for display/colour helpers.
        // Also count players who've actually joined (claimed their slot) for the
        // read-only "Players Joined" row.
        const [{ data: teams }, { count: joinedCount }, { count: playerCount }] = await Promise.all([
          supabase.from('teams').select('id, name, team_index, color_index').eq('trip_id', tripId).order('team_index'),
          supabase.from('trip_players').select('id', { count: 'exact', head: true }).eq('trip_id', tripId).eq('is_claimed', true),
          supabase.from('trip_players').select('id', { count: 'exact', head: true }).eq('trip_id', tripId),
        ])
        if (!cancelled) setCommissionerData({ teams: teams || [], joinedCount: joinedCount ?? 0, playerCount: playerCount ?? 0 })
      })()
    }
    if (page === 'courses' && !coursesData) { (async () => { await loadCoursesData() })() }
    if (page === 'archives' && !archivesData) {
      (async () => {
        const todayIso = new Date().toISOString().slice(0, 10)
        const { data } = await supabase.from('trips').select('*').eq('group_id', groupId).is('deleted_at', null).lt('end_date', todayIso).order('start_date', { ascending: false })
        if (!cancelled) setArchivesData(data || [])
      })()
    }
    if (page === 'flights' && !flightsData) {
      (async () => {
        const [tpRes, flRes] = await Promise.all([
          supabase.from('trip_players').select('id, user_id, claimed_user_id, first_name, last_name, guest_name').eq('trip_id', tripId).order('last_name'),
          supabase.from('flights').select('*').eq('trip_id', tripId),
        ])
        const players = (tpRes.data || []).map(tp => ({ ...tp, name: [tp.first_name, tp.last_name].filter(Boolean).join(' ') || tp.guest_name || 'Player' }))
        const byPlayer = {}; (flRes.data || []).forEach(f => { byPlayer[f.trip_player_id] = f })
        if (!cancelled) setFlightsData({ players, byPlayer })
      })()
    }
    return () => { cancelled = true }
  }, [page, tripId, groupId, tripStartDate, tripEndDate, playersData, commissionerData, coursesData, archivesData, flightsData, loadCoursesData])

  const drawerVisible = open && !page
  // Back: to the Menu root, unless this page was opened straight from a deep link (a
  // Getting started tip, for example). Then the Menu was never seen, so Back closes it
  // and returns to the screen the tap came from.
  const backToDrawer = () => { if (initialPage && page === initialPage) onClose(); else setPage(null) }

  async function saveCourseEdit(courseData) {
    if (!editRound) return
    setSavingCourse(true)
    const { error } = await supabase.from('rounds').update({
      golfcourse_id: courseData.golfcourse_id ?? null,
      club_name: courseData.club_name ?? null,
      course_name: courseData.course_name || courseData.club_name || editRound.course_name,
      tee_name: courseData.tee_name ?? null,
      course_rating: courseData.course_rating ?? null,
      slope_rating: courseData.slope_rating ?? null,
      holes: courseData.holes ?? null,
      location_city: courseData.location_city ?? null,
      location_state: courseData.location_state ?? null,
      location_lat: courseData.location_lat ?? null,
      location_lon: courseData.location_lon ?? null,
      par_total: courseData.par_total ?? null,
      handicap_par: courseData.handicap_par ?? null,
      handicap_allowance: courseData.handicap_allowance ?? null,
      number_of_holes: courseData.number_of_holes ?? null,
      tees: courseData.tees ?? null,
    }).eq('id', editRound.id)
    if (!error) {
      // Seed a player_rounds row for every current trip player with the round's
      // default tee, so all players start on the same tee chosen during course
      // setup. ignoreDuplicates → never overwrite a player who already has a
      // customised tee (forward-only; existing selections are preserved). New
      // players added later have no row and fall back to this round-level default
      // via resolvePlayerTee.
      const defaultTee = {
        tee_name: courseData.tee_name ?? null,
        slope: courseData.slope_rating ?? null,
        rating: courseData.course_rating ?? null,
        par: courseData.par_total ?? null,
      }
      if (defaultTee.tee_name || defaultTee.slope != null) {
        const { data: tps } = await supabase.from('trip_players').select('id').eq('trip_id', tripId)
        const rows = (tps || []).map(tp => ({ trip_player_id: tp.id, round_id: editRound.id, ...defaultTee }))
        if (rows.length) {
          await supabase.from('player_rounds')
            .upsert(rows, { onConflict: 'trip_player_id,round_id', ignoreDuplicates: true })
        }
      }
      // Propagate corrected course data to EXISTING player_rounds rows so course
      // handicaps recompute (e.g. fixing a bad scanned par). Par is course-wide
      // (same across tees), so every row for this round must carry the new
      // par_total; rating/slope refresh only where the row's tee matches an
      // edited tee. Seeded rows above already match, so this is a no-op for a
      // fresh course and the actual fix for an edit. (No-op on the fresh path.)
      const teesByName = new Map((courseData.tees || []).map(t => [t.name, t]))
      const { data: prs } = await supabase.from('player_rounds')
        .select('trip_player_id, tee_name, rating, slope, par').eq('round_id', editRound.id)
      if (prs && prs.length) {
        const updates = prs.map(pr => {
          const t = pr.tee_name ? teesByName.get(pr.tee_name) : null
          return {
            trip_player_id: pr.trip_player_id, round_id: editRound.id, tee_name: pr.tee_name,
            par: courseData.par_total ?? pr.par,
            rating: t ? t.rating : pr.rating,
            slope: t ? t.slope : pr.slope,
          }
        })
        await supabase.from('player_rounds').upsert(updates, { onConflict: 'trip_player_id,round_id' })
      }
    }
    setSavingCourse(false)
    if (!error) {
      setEditRound(null)
      loadCoursesData()          // refresh in place
      if (onRoundsChanged) onRoundsChanged() // update every other widget instantly
    }
  }

  // Add a golf round on a previously non-golf day (replaces the placeholder). The
  // round starts as a TBD with a VISIBLE type — 'none' rounds are filtered out of
  // the Scorecard, Leaderboard, Tee Times and live banner, so a 'none' round would
  // only show on this page and never propagate to those tabs. Default to
  // 'tournament' on a tournament trip (matching the wizard) else 'practice'; the
  // commissioner can still change it via the type pill. Then reload/broadcast.
  async function addRound(date) {
    const { data: existing } = await supabase.from('rounds').select('round_number').eq('trip_id', tripId)
    const nextNum = (existing || []).reduce((m, r) => Math.max(m, r.round_number || 0), 0) + 1
    // tournamentOn = trips.team_mode (a tournament is set up). Old "no tournament"
    // trips are stored as format 'stroke_play' with team_mode false.
    const defaultType = tournamentOn && tournamentFormat ? 'tournament' : 'practice'
    const { error } = await supabase.from('rounds').insert({
      trip_id: tripId, round_number: nextNum, date, course_name: 'TBD', round_type: defaultType, status: 'upcoming',
    })
    if (error) {
      console.error('[MenuDrawer] addRound failed:', error)
      return
    }
    loadCoursesData()          // refresh in place (the day now has a round)
    if (onRoundsChanged) onRoundsChanged()
  }

  // Persist a per-player tee selection for a round, then update local courses
  // state so the Handicaps table recomputes immediately. Any trip member may do
  // this. player_rounds is in the realtime publication, so the live scorecard /
  // banner recalc on their own — including on completed rounds.
  async function changePlayerTee(round, player, tee) {
    const row = {
      trip_player_id: player.id,
      round_id: round.id,
      // Store the display label (e.g. "White" or, on a gender collision, "White
      // (W)") so it round-trips with the tee <select> value.
      tee_name: tee?.label ?? tee?.name ?? null,
      slope: tee?.slope ?? null,
      rating: tee?.rating ?? null,
      par: tee?.par ?? null,
    }
    setCoursesData(prev => prev
      ? { ...prev, playerRounds: { ...prev.playerRounds, [`${round.id}:${player.id}`]: row } }
      : prev)
    const { error } = await supabase.from('player_rounds')
      .upsert(row, { onConflict: 'trip_player_id,round_id' })
    if (error) {
      // eslint-disable-next-line no-console
      console.error('[MenuDrawer] player tee save failed:', error)
    }
  }

  async function changeRoundType(roundId, type) {
    const { error } = await supabase.from('rounds').update({ round_type: type }).eq('id', roundId)
    if (error) return
    // Update the badge locally (in roundsByDate) and refresh the home widgets.
    setCoursesData(prev => {
      if (!prev) return prev
      const roundsByDate = {}
      for (const [d, rs] of Object.entries(prev.roundsByDate)) {
        roundsByDate[d] = rs.map(r => r.id === roundId ? { ...r, round_type: type } : r)
      }
      return { ...prev, roundsByDate }
    })
    if (onRoundsChanged) onRoundsChanged()
  }

  // Tee time for one pairing slot of a round (null clears it). Same column the Tee
  // times tab writes; patch the cached Schedule page in place and tell the dashboard
  // so the Tee times tab, Home card and live banner pick it up.
  async function saveTeeTime(roundId, col, display) {
    const { error } = await supabase.from('rounds').update({ [col]: display }).eq('id', roundId)
    if (error) {
      console.error('[MenuDrawer] tee time save failed:', error)
      return
    }
    setCoursesData(prev => {
      if (!prev) return prev
      const roundsByDate = {}
      for (const [d, rs] of Object.entries(prev.roundsByDate)) {
        roundsByDate[d] = rs.map(r => r.id === roundId ? { ...r, [col]: display } : r)
      }
      return { ...prev, roundsByDate }
    })
    if (onRoundsChanged) onRoundsChanged()
  }

  // Persist a day-type change on the trip's schedule (trips.schedule JSONB).
  async function setDayType(date, dayType) {
    const { data: tripRow } = await supabase.from('trips').select('schedule').eq('id', tripId).maybeSingle()
    const sched = Array.isArray(tripRow?.schedule) ? [...tripRow.schedule] : []
    const i = sched.findIndex(d => d && d.date === date)
    if (i >= 0) sched[i] = { ...sched[i], type: dayType }
    else sched.push({ date, type: dayType })
    await supabase.from('trips').update({ schedule: sched }).eq('id', tripId)
  }

  // Revert a golf round back to a non-golf day: delete the round (and its
  // dependent rows) and mark the day Travel/Non-Golf, so the Courses page shows
  // the slim placeholder again. Invoked from the Edit Course modal.
  async function revertRoundToDay(round, dayType) {
    const label = dayType === 'travel' ? 'Travel Day' : 'Non-Golf Day'
    if (!window.confirm(`Remove this round and set ${fmtShort(round.date)} to ${label}? This deletes the round and any scores entered for it.`)) return

    // Remove dependent rows first (FKs may not cascade), then the round.
    await supabase.from('scores').delete().eq('round_id', round.id)
    const { data: prs } = await supabase.from('pairings').select('id').eq('round_id', round.id)
    const pairIds = (prs || []).map(p => p.id)
    if (pairIds.length) await supabase.from('pairing_players').delete().in('pairing_id', pairIds)
    await supabase.from('pairings').delete().eq('round_id', round.id)
    await supabase.from('player_rounds').delete().eq('round_id', round.id)
    await supabase.from('course_holes').delete().eq('round_id', round.id)
    const { error } = await supabase.from('rounds').delete().eq('id', round.id)
    if (error) { console.error('[MenuDrawer] revertRoundToDay failed:', error); return }

    await setDayType(round.date, dayType)
    setEditRound(null)         // close the Edit modal
    loadCoursesData()          // refresh in place — the day now shows the placeholder
    if (onRoundsChanged) onRoundsChanged()
  }

  // Delete a round entirely (Schedule & Courses → "Remove round"). Clears its
  // dependent rows first (FKs may not cascade), then the round. Warns harder when
  // the round already has scores.
  async function removeRound(round) {
    const scored = scoredRounds?.has(round.id)
    const msg = scored
      ? 'Remove this round? This permanently deletes the round AND all scores entered for it.'
      : 'Remove this round?'
    if (!window.confirm(msg)) return

    await supabase.from('scores').delete().eq('round_id', round.id)
    await supabase.from('drinks').delete().eq('round_id', round.id)
    const { data: prs } = await supabase.from('pairings').select('id').eq('round_id', round.id)
    const pairIds = (prs || []).map(p => p.id)
    if (pairIds.length) await supabase.from('pairing_players').delete().in('pairing_id', pairIds)
    await supabase.from('pairings').delete().eq('round_id', round.id)
    await supabase.from('player_rounds').delete().eq('round_id', round.id)
    await supabase.from('course_holes').delete().eq('round_id', round.id)
    const { error } = await supabase.from('rounds').delete().eq('id', round.id)
    if (error) { console.error('[MenuDrawer] removeRound failed:', error); return }

    setEditRound(null)         // close the Edit Course modal
    loadCoursesData()          // refresh in place
    if (onRoundsChanged) onRoundsChanged() // propagate to scorecard / leaderboard / tee times / banner
  }

  // Save a manual course-name edit (pencil next to the name). `name` overwrites
  // the round's primary display name (club_name, or course_name when there's no
  // club_name); `scName` is the optional scorecard pill override (blank → auto).
  async function saveNameEdit(name, scName) {
    const round = editName
    if (!round) return
    const primaryField = round.club_name ? 'club_name' : 'course_name'
    const trimmed = (name || '').trim()
    const patch = { scorecard_name: (scName || '').trim() || null }
    if (trimmed) patch[primaryField] = trimmed
    setSavingName(true)
    const { error } = await supabase.from('rounds').update(patch).eq('id', round.id)
    setSavingName(false)
    if (error) { console.error('[MenuDrawer] saveNameEdit failed:', error); return }
    setEditName(null)
    loadCoursesData()          // refresh in place
    if (onRoundsChanged) onRoundsChanged() // update the Scores-tab pill + other widgets
  }

  // "Keep score" toggle (Edit Course modal): when off, the round is hidden from
  // the Scores tab + leaderboard but still shows in Tee Times / Schedule.
  async function toggleRoundScoring(round, keepScore) {
    const noScoring = !keepScore
    const { error } = await supabase.from('rounds').update({ no_scoring: noScoring }).eq('id', round.id)
    if (error) { console.error('[MenuDrawer] toggleRoundScoring failed:', error); return }
    setEditRound(prev => (prev && prev.id === round.id ? { ...prev, no_scoring: noScoring } : prev))
    loadCoursesData()          // refresh in place
    if (onRoundsChanged) onRoundsChanged() // update Scores tab / leaderboard
  }

  // Round-type selector now only sets the round type (Tournament/Practice/Not
  // Set). Converting a day to Travel/Non-Golf lives in the Edit Course modal.
  function handleRoundTypeSelect(round, val) {
    changeRoundType(round.id, val)
  }

  // ── Meals ──
  // Quick field updates from the sub-card (meal-type pill, custom label): patch
  // the row, then reload the page + refresh other views.
  async function patchMeal(meal, patch) {
    const { error } = await supabase.from('meals').update(patch).eq('id', meal.id)
    if (error) { console.error('[MenuDrawer] patchMeal failed:', error); return }
    loadCoursesData()
    if (onRoundsChanged) onRoundsChanged()
  }
  const changeMealType = (meal, type) => patchMeal(meal, { meal_type: type, ...(type !== 'other' ? { custom_label: null } : {}) })
  const setMealCustomLabel = (meal, label) => patchMeal(meal, { custom_label: label || null })

  // Add (insert) or edit (update) a meal from the modal.
  async function saveMeal(mealData) {
    setSavingMeal(true)
    const { id, day, ...fields } = mealData
    const { error } = id
      ? await supabase.from('meals').update(fields).eq('id', id)
      : await supabase.from('meals').insert({ trip_id: tripId, day, ...fields })
    setSavingMeal(false)
    if (error) { console.error('[MenuDrawer] saveMeal failed:', error); return }
    setEditMeal(null)
    loadCoursesData()
    if (onRoundsChanged) onRoundsChanged()
  }

  async function deleteMeal(meal) {
    if (!window.confirm('Delete this meal?')) return
    setSavingMeal(true)
    const { error } = await supabase.from('meals').delete().eq('id', meal.id)
    setSavingMeal(false)
    if (error) { console.error('[MenuDrawer] deleteMeal failed:', error); return }
    setEditMeal(null)
    loadCoursesData()
    if (onRoundsChanged) onRoundsChanged()
  }

  // ── Stays ──
  async function saveStay(stayData) {
    setSavingStay(true)
    const { id, ...fields } = stayData
    const write = (payload) => id
      ? supabase.from('stays').update(payload).eq('id', id)
      : supabase.from('stays').insert({ trip_id: tripId, ...payload })
    let { error } = await write(fields)
    // The `address` column exists only after migration 20260653. If it hasn't
    // been run yet the write fails ("column address does not exist") — retry
    // without address so the rest of the stay still saves (address persists once
    // the migration is applied).
    if (error && /address/i.test(error.message || '') && 'address' in fields) {
      const { address, ...rest } = fields
      ;({ error } = await write(rest))
    }
    setSavingStay(false)
    if (error) {
      console.error('[MenuDrawer] saveStay failed:', error)
      alert('Could not save the stay: ' + (error.message || 'unknown error'))
      return
    }
    setEditStay(null)
    loadCoursesData()
    if (onRoundsChanged) onRoundsChanged()
  }

  async function deleteStay(stay) {
    if (!window.confirm('Delete this stay?')) return
    setSavingStay(true)
    const { error } = await supabase.from('stays').delete().eq('id', stay.id)
    setSavingStay(false)
    if (error) { console.error('[MenuDrawer] deleteStay failed:', error); return }
    setEditStay(null)
    loadCoursesData()
    if (onRoundsChanged) onRoundsChanged()
  }

  return (
    <>
      {/* The Menu screen (open while the Menu tab is active) */}
      {drawerVisible && (
      <div style={s.drawer}>
        <div style={s.drawerHeader}>
          {/* Photo/initials (opens Profile) with the camera badge (photo picker). */}
          <span style={{ position: 'relative', flexShrink: 0 }}>
            <button style={s.badgeBtn} onClick={goToProfile} aria-label="My profile">
              <ProfileBadge style={{ ...s.profileBadge, opacity: photo.busy ? 0.5 : 1 }} />
            </button>
            <button style={s.cameraDot} onClick={photo.edit} disabled={photo.busy}
              aria-label={photo.hasPhoto ? 'Edit profile photo' : 'Add profile photo'}>
              <Icon name="photo" size={11} strokeWidth={2.2} style={{ color: '#fff' }} />
            </button>
            {photo.input}
          </span>
          <button style={s.profileBtn} onClick={goToProfile}>
            <span style={s.profileName}>{firstName}</span>
            <span style={s.profileLink}>{photo.busy ? 'Uploading photo' : [isCommissioner ? 'Commissioner' : null, tripName].filter(Boolean).join(' · ')}</span>
            {photo.error && <span style={s.photoErr}>{photo.error}</span>}
          </button>
          <button style={{ ...s.iconBox, background: 'var(--paper)' }} onClick={goToProfile} aria-label="Profile"><Icon name="user" size={18} /></button>
        </div>
        <div style={s.nav}>
          {/* Your clubhouse: the player's home across trips, always first */}
          <div style={{ ...s.group, borderColor: 'var(--primary)' }}>
            <button style={{ ...s.item, borderTop: 'none', padding: '14px 14px' }} onClick={() => { onClose(); navigate('/home') }}>
              <span style={{ ...s.clubTile, position: 'relative' }}>
                <Icon name="clubhouse" size={18} />
                {otherTripUnread && <span className="unread-dot" aria-label="Unread messages in another trip" />}
              </span>
              <span style={{ minWidth: 0, flex: 1 }}>
                <span style={s.itemLabel}>Your clubhouse</span>
                <span style={s.itemSub}>All trips, career stats, trophy room</span>
              </span>
              <RowChevron />
            </button>
          </div>
          {/* This trip */}
          <div style={s.groupLabel}><span style={s.groupRule} />This trip<span style={s.groupRule} /></div>
          <div style={s.group}>
            {MENU_ITEMS.filter(item => (item.id !== 'archives' || FEATURES.archives) && item.id !== 'support').map((item, i) => (
              <button key={item.id} style={{ ...s.item, ...(i === 0 ? { borderTop: 'none' } : null) }} onClick={() => setPage(item.id)}>
                <span style={s.iconBox}><Icon name={item.iconName} size={18} /></span>
                <span style={{ minWidth: 0, flex: 1 }}>
                  <span style={s.itemLabel}>{item.label}</span>
                  <span style={s.itemSub}>{item.sub}</span>
                </span>
                <RowChevron />
              </button>
            ))}
          </div>
          {/* Commissioner */}
          {isCommissioner && (
            <>
              <div style={s.groupLabel}><span style={s.groupRule} />Commissioner<span style={s.groupRule} /></div>
              <div style={s.group}>
                <button style={{ ...s.item, borderTop: 'none' }} onClick={() => setPage(COMMISSIONER_ITEM.id)}>
                  <span style={{ ...s.iconBox, background: 'var(--primary)', borderColor: 'var(--primary)', color: '#fff' }}><Icon name={COMMISSIONER_ITEM.iconName} size={18} /></span>
                  <span style={{ minWidth: 0, flex: 1 }}>
                    <span style={s.itemLabel}>{COMMISSIONER_ITEM.label}</span>
                    <span style={s.itemSub}>{COMMISSIONER_ITEM.sub}</span>
                  </span>
                  <RowChevron />
                </button>
              </div>
            </>
          )}
          {/* You */}
          <div style={s.groupLabel}><span style={s.groupRule} />You<span style={s.groupRule} /></div>
          <div style={s.group}>
            <button style={{ ...s.item, borderTop: 'none' }} onClick={goToProfile}>
              <span style={s.iconBox}><Icon name="user" size={18} /></span>
              <span style={{ minWidth: 0, flex: 1 }}>
                <span style={s.itemLabel}>Profile</span>
                <span style={s.itemSub}>Photo, phone, notifications</span>
              </span>
              <RowChevron />
            </button>
            {MENU_ITEMS.filter(item => item.id === 'support').map(item => (
              <button key={item.id} style={s.item} onClick={() => setPage(item.id)}>
                <span style={s.iconBox}><Icon name={item.iconName} size={18} /></span>
                <span style={{ minWidth: 0, flex: 1 }}>
                  <span style={s.itemLabel}>{item.label}</span>
                  <span style={s.itemSub}>{item.sub}</span>
                </span>
                <RowChevron />
              </button>
            ))}
          </div>
          <LeaveTripAction tripId={tripId} tripName={tripName} groupId={groupId} userId={currentUserId}
            isCommissioner={isCommissioner} rosterLocked={rosterLocked}
            onLeft={async () => { await fetchUserGroups(); onClose(); navigate('/home') }} />
        </div>
        {/* Footer: app name, App info and Install guide, version. */}
        <div style={s.drawerFooter}>
          <div style={s.footerRule} />
          <div style={s.footerBrand}>Trip Clubhouse</div>
          <div style={s.footerLinks}>
            <button style={s.footerLink} onClick={() => setPage('app-info')}>App info</button>
            <span aria-hidden="true">·</span>
            <button style={s.footerLink} onClick={() => setPage('app-info')}>Install guide</button>
            <span aria-hidden="true">·</span>
            <button style={s.footerLink} onClick={() => { onClose(); navigate('/terms') }}>Terms</button>
            <span aria-hidden="true">·</span>
            <button style={s.footerLink} onClick={() => { onClose(); navigate('/privacy') }}>Privacy</button>
            <span aria-hidden="true">·</span>
            <span>Version {APP_VERSION.replace(/\.0$/, '')}</span>
          </div>
        </div>
      </div>
      )}

      {/* Secondary pages */}
      {page === 'switch-trip' && (
        <SecondaryPage context={groupName} title="Switch trip" onBack={backToDrawer}>
          <TripSwitcherPage
            userId={currentUserId}
            currentTripId={activeTripId}
            unreadTripIds={unreadTripIds}
            onPick={id => { onClose(); switchTrip(id) }}
            onCreate={() => { onClose(); navigate('/onboarding/trip') }}
            onRestore={id => restoreTrip(id)}
          />
        </SecondaryPage>
      )}
      {page === 'commissioner' && isCommissioner && (
        <SecondaryPage context={tripName} title="Commissioner tools" onBack={backToDrawer}>
          <CommissionerPage
            data={commissionerData}
            tripId={tripId}
            groupId={groupId}
            groupName={groupName}
            tripName={tripName}
            tripStartDate={tripStartDate}
            tripEndDate={tripEndDate}
            rosterLocked={rosterLocked}
            onOpenPlayers={() => setPage('players')}
            onTeamCountChanged={() => {
              // Teams added/removed (players may be unassigned): reload this page,
              // the Players tab and the trip screen's teams.
              setCommissionerData(null)
              setPlayersData(null)
              onTeamsChanged?.()
            }}
            onNameChanged={name => { patchTrip?.(tripId, { name }); onTripUpdate?.() }}
            onDatesChanged={(start, end) => {
              // Trip dates + every round/meal/lodging date moved: refresh the
              // trip and rounds, and drop the cached Schedule page so it reloads.
              patchTrip?.(tripId, { start_date: start, end_date: end })
              setCoursesData(null)
              onTripUpdate?.()
              onRoundsChanged?.()
            }}
            handicapAllowance={handicapAllowance}
            tournamentFormat={tournamentFormat}
            tournamentOn={tournamentOn}
            purseAmount={purseAmount}
            showPurseOnHome={showPurseOnHome}
            inviteToken={inviteToken}
            onTripUpdate={onTripUpdate}
            onDeleteTrip={async () => {
              const { error } = await softDeleteTrip(tripId)
              if (error) { window.alert('Delete failed. Please try again.'); return }
              onClose(); navigate('/groups')
            }}
            onTeamsSaved={next => {
              setCommissionerData(prev => (prev ? { ...prev, teams: next } : prev))
              setPlayersData(null)   // refresh team names on the Players tab
            }}
          />
        </SecondaryPage>
      )}
      {page === 'players' && (
        <SecondaryPage context={groupName} title="Players and teams" onBack={backToDrawer}>
          <PlayersPage data={playersData} isCommissioner={isCommissioner} currentUserId={currentUserId} onReload={() => setPlayersData(null)} groupId={groupId} rosterLocked={rosterLocked} inviteToken={inviteToken} />
        </SecondaryPage>
      )}
      {page === 'courses' && (
        <SecondaryPage context={tripName} title="Schedule and courses" onBack={backToDrawer}>
          <CoursesPage
            data={coursesData} isCommissioner={isCommissioner} readOnly={readOnly}
            onEditCourse={setEditRound} onEditName={setEditName} allowance={handicapAllowance} scoredRounds={scoredRounds}
            onRoundTypeChange={handleRoundTypeSelect} onChangePlayerTee={changePlayerTee} onSaveTeeTime={saveTeeTime} onAddRound={addRound}
            onEditStay={setEditStay} onAddStay={(date) => setEditStay({ __new: true, check_in: date })}
            onEditMeal={setEditMeal} onAddMeal={(date) => setEditMeal({ __new: true, day: date, meal_type: 'dinner' })}
          />
        </SecondaryPage>
      )}
      {page === 'flights' && (
        <SecondaryPage context={tripName} title="Flights" onBack={backToDrawer}>
          <FlightsPage
            data={flightsData} tripId={tripId}
            isCommissioner={isCommissioner} currentUserId={currentUserId}
            onUpdate={(tpId, fields) => setFlightsData(prev => ({
              ...prev,
              byPlayer: { ...prev.byPlayer, [tpId]: { ...(prev.byPlayer[tpId] || {}), trip_player_id: tpId, ...fields } },
            }))}
          />
        </SecondaryPage>
      )}
      {page === 'rules' && (
        <SecondaryPage context={tripName} title="Rules" onBack={backToDrawer}>
          <RulesPage tripId={tripId} isCommissioner={isCommissioner} tournamentFormat={tournamentFormat} tournamentOn={tournamentOn} bonusGames={bonusGames} />
        </SecondaryPage>
      )}
      {page === 'archives' && (
        <SecondaryPage context={groupName} title="Archives" onBack={backToDrawer}>
          <ArchivesPage data={archivesData} />
        </SecondaryPage>
      )}
      {page === 'app-info' && (
        <SecondaryPage context="Trip Clubhouse" title="App info" onBack={backToDrawer}>
          <AppInfoPage />
        </SecondaryPage>
      )}
      {page === 'support' && (
        <SecondaryPage context={tripName} title="Support" onBack={backToDrawer}>
          <SupportForm tripId={tripId} tripName={tripName} userId={currentUserId} framed />
        </SecondaryPage>
      )}

      {/* Commissioner course-edit modal */}
      {editRound && (
        <div style={s.modalOverlay} onClick={() => !savingCourse && !courseFlow && setEditRound(null)}>
          <div style={s.modalSheet} onClick={e => e.stopPropagation()}>
            {courseFlow ? (
            <CourseScanFlow
              initialReview={courseFlow === 'edit' ? roundToReview(editRound, handicapAllowance ?? 100) : null}
              globalAllowance={handicapAllowance ?? 100}
              onBack={() => setCourseFlow(null)}
              onClose={() => { setCourseFlow(null); setEditRound(null) }}
              onSave={saveCourseEdit}
            />
            ) : (
            <>
            <div style={s.modalTitle}>
              <span>Edit Course</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
                <button style={manualAddLinkStyle} onClick={() => setCourseFlow('scan')}>+ Manually add course</button>
                <button style={s.modalClose} onClick={() => setEditRound(null)} aria-label="Close"><Icon name="close" size={14} /></button>
              </div>
            </div>
            <CourseSearchInput
              initialValue={editRound.club_name || editRound.course_name || ''}
              onCourseSelected={saveCourseEdit}
            />
            {Array.isArray(editRound.holes) && editRound.holes.length > 0 && (
              <button style={editDetailsBtnStyle} onClick={() => setCourseFlow('edit')}>
                Edit course details (par, ratings, stroke index)
              </button>
            )}
            {savingCourse && <div style={{ ...s.muted, textAlign: 'center', marginTop: '10px' }}>Saving…</div>}
            {/* Keep score toggle — off = tee-times-only round (hidden from Scores). */}
            <div style={{ borderTop: '1px solid var(--paper-2)', marginTop: 16, paddingTop: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ ...modalFieldLabel, margin: 0 }}>Keep score for this round</div>
                  <div style={{ fontSize: 11, color: 'var(--slate)', marginTop: 4 }}>Off: shows in Tee Times and Schedule &amp; Courses, but not the Scores tab.</div>
                </div>
                <button
                  role="switch" aria-checked={!editRound.no_scoring} aria-label="Keep score for this round"
                  onClick={() => toggleRoundScoring(editRound, !!editRound.no_scoring)}
                  style={{ width: 44, height: 26, borderRadius: 13, border: 'none', cursor: 'pointer', flexShrink: 0, padding: 0, position: 'relative', background: editRound.no_scoring ? 'var(--line)' : 'var(--primary)', transition: 'background 0.15s' }}
                >
                  <span style={{ position: 'absolute', top: 3, left: editRound.no_scoring ? 3 : 21, width: 20, height: 20, borderRadius: '50%', background: '#fff', transition: 'left 0.15s' }} />
                </button>
              </div>
            </div>
            {/* Convert this day to a non-golf day (moved here from the type pill). */}
            <div style={{ borderTop: '1px solid var(--paper-2)', marginTop: 16, paddingTop: 12 }}>
              <div style={modalFieldLabel}>Change day type</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button style={convertDayBtnStyle} onClick={() => revertRoundToDay(editRound, 'travel')}>Travel Day</button>
                <button style={convertDayBtnStyle} onClick={() => revertRoundToDay(editRound, 'non_golf')}>Non-Golf Day</button>
              </div>
              <div style={{ fontSize: 11, color: 'var(--slate)', marginTop: 6 }}>Removes this round and any scores entered for it.</div>
            </div>
            {/* Delete the round entirely, leaving the day as a golf day. */}
            <div style={{ borderTop: '1px solid var(--paper-2)', marginTop: 16, paddingTop: 12 }}>
              <button style={removeRoundBtnStyle} onClick={() => removeRound(editRound)}>Remove round</button>
              <div style={{ fontSize: 11, color: 'var(--slate)', marginTop: 6 }}>Deletes this round and any scores entered for it. The day stays a golf day.</div>
            </div>
            </>
            )}
          </div>
        </div>
      )}

      {/* Manual course-name + scorecard-pill-name editor (pencil next to name) */}
      {editName && (
        <NameEditModal round={editName} saving={savingName} onSave={saveNameEdit} onClose={() => setEditName(null)} />
      )}

      {/* Meal add/edit modal */}
      {editMeal && (
        <MealModal meal={editMeal} saving={savingMeal} onSave={saveMeal} onDelete={deleteMeal} onClose={() => setEditMeal(null)} />
      )}

      {/* Stay add/edit modal */}
      {editStay && (
        <StayModal stay={editStay} saving={savingStay} tripStartDate={tripStartDate} tripEndDate={tripEndDate} onSave={saveStay} onDelete={deleteStay} onClose={() => setEditStay(null)} />
      )}
    </>
  )
}
