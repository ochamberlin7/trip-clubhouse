import { test } from 'node:test'
import assert from 'node:assert/strict'
import { detectPlatform, welcomeCards, defaultPhoneTab, shouldShowWelcome, WELCOME_SEEN_KEY } from './welcomeTips.js'

const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const CHROME_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1'
const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 300.0'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'
const MAC = IPAD

test('detectPlatform: phones and browsers', () => {
  assert.equal(detectPlatform(SAFARI), 'ios')
  assert.equal(detectPlatform(CHROME_IOS), 'ios-inapp')
  assert.equal(detectPlatform(INSTAGRAM), 'ios-inapp')
  assert.equal(detectPlatform(ANDROID), 'android')
  assert.equal(detectPlatform(IPAD, { maxTouchPoints: 5 }), 'ios')
  assert.equal(detectPlatform(MAC), 'other')
  assert.equal(detectPlatform(SAFARI, { standalone: true }), 'standalone')
})

test('welcomeCards: Home Screen card only where it can help', () => {
  assert.deepEqual(welcomeCards('ios'), ['home', 'join', 'start', 'invite'])
  assert.deepEqual(welcomeCards('android'), ['home', 'join', 'start', 'invite'])
  assert.deepEqual(welcomeCards('ios-inapp'), ['home', 'join', 'start', 'invite'])
  assert.deepEqual(welcomeCards('standalone'), ['join', 'start', 'invite'])
  assert.deepEqual(welcomeCards('other'), ['join', 'start', 'invite'])
})

test('defaultPhoneTab', () => {
  assert.equal(defaultPhoneTab('android'), 'android')
  assert.equal(defaultPhoneTab('ios'), 'ios')
  assert.equal(defaultPhoneTab('ios-inapp'), 'ios')
})

test('shouldShowWelcome: new accounts that have not seen it', () => {
  assert.equal(shouldShowWelcome(null), false)
  assert.equal(shouldShowWelcome({ created_at: '2026-12-11T10:00:00Z', user_metadata: {} }), true)
  assert.equal(shouldShowWelcome({ created_at: '2026-12-11T10:00:00Z', user_metadata: { [WELCOME_SEEN_KEY]: '2026-12-11' } }), false)
  assert.equal(shouldShowWelcome({ created_at: '2026-10-01T10:00:00Z', user_metadata: {} }), false)
})
