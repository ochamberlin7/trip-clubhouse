// Welcome tips: the short set of cards a new member sees over Your clubhouse the first
// time they sign in (components/WelcomeTips.jsx). Pure logic here so it can be tested.

// Accounts created before the tips shipped never get them automatically; they can open
// them from Profile > Show welcome tips.
export const WELCOME_TIPS_SINCE = '2026-12-10T00:00:00Z'
// Saved in the account's auth metadata once the tips have been shown.
export const WELCOME_SEEN_KEY = 'welcome_tips_seen'

// Which phone and browser we're on, for card 1 (Add to Home Screen).
//   standalone  already opened from the Home Screen: card 1 is dropped
//   ios         Safari on iPhone or iPad: Share > Add to Home Screen
//   ios-inapp   another browser on iPhone (Chrome, Gmail, Instagram…): send them to Safari
//   android     Chrome on Android: menu > Install app
//   other       a computer: card 1 is dropped
export function detectPlatform(userAgent = '', { standalone = false, maxTouchPoints = 0 } = {}) {
  if (standalone) return 'standalone'
  const ua = String(userAgent)
  const iPadOS = /Macintosh/.test(ua) && maxTouchPoints > 1
  if (/iPhone|iPad|iPod/.test(ua) || iPadOS) {
    // Safari's UA has "Safari" and none of the other browsers' or in-app tokens.
    const inApp = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|FBAN|FBAV|Instagram|Line\/|Twitter|LinkedInApp|Snapchat/.test(ua) || !/Safari/.test(ua)
    return inApp ? 'ios-inapp' : 'ios'
  }
  if (/Android/.test(ua)) return 'android'
  return 'other'
}

// The cards to show, in order.
export function welcomeCards(platform) {
  const cards = ['join', 'start', 'invite']
  return platform === 'standalone' || platform === 'other' ? cards : ['home', ...cards]
}

// Card 1 opens on the tab for this phone.
export function defaultPhoneTab(platform) {
  return platform === 'android' ? 'android' : 'ios'
}

// Show automatically only for accounts made since the tips shipped that haven't seen them.
export function shouldShowWelcome(user) {
  if (!user) return false
  if (user.user_metadata?.[WELCOME_SEEN_KEY]) return false
  return !!user.created_at && user.created_at >= WELCOME_TIPS_SINCE
}
