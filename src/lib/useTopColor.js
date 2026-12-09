import { useEffect } from 'react'

// iOS 26 Safari draws a frosted fade under the status bar and tints it from the page's
// theme-color and background. The app default is stone, which shows as a white band
// over a green masthead. A screen whose header is green calls useTopColor('--primary')
// so the fade matches it; the stone default comes back when the screen unmounts.
export function useTopColor(token) {
  useEffect(() => {
    const root = document.documentElement
    const color = getComputedStyle(root).getPropertyValue(token).trim()
    if (!color) return
    const meta = document.querySelector('meta[name="theme-color"]')
    const before = { meta: meta?.getAttribute('content'), html: root.style.backgroundColor, body: document.body.style.backgroundColor }
    meta?.setAttribute('content', color)
    root.style.backgroundColor = color
    document.body.style.backgroundColor = color
    return () => {
      if (meta && before.meta) meta.setAttribute('content', before.meta)
      root.style.backgroundColor = before.html
      document.body.style.backgroundColor = before.body
    }
  }, [token])
}
