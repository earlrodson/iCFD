'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

// Copies every stylesheet from the opener document into the popup's own document — a popup
// opened via window.open() gets a blank document with no <link> to the app's Tailwind output,
// so none of our utility classes would render without this.
function copyStyles(targetDoc: Document) {
  Array.from(document.styleSheets).forEach((sheet) => {
    try {
      const rules = Array.from(sheet.cssRules).map((r) => r.cssText).join('\n')
      const style = targetDoc.createElement('style')
      style.textContent = rules
      targetDoc.head.appendChild(style)
    } catch {
      // Cross-origin stylesheet (e.g. a font CDN) — cssRules throws; link it instead of inlining.
      if (sheet.href) {
        const link = targetDoc.createElement('link')
        link.rel = 'stylesheet'
        link.href = sheet.href
        targetDoc.head.appendChild(link)
      }
    }
  })
}

// Opens a same-origin popup window and hands back a DOM node inside it to render a React portal
// into — the popup shares this tab's JS realm (same window.open() call, no new process/sandbox),
// so state set via the opener's React tree (e.g. the current slide index) stays in sync with
// whatever's portaled into the popup automatically, no BroadcastChannel/postMessage needed.
export function usePresenterWindow(title: string) {
  const [popup, setPopup] = useState<Window | null>(null)
  const [container, setContainer] = useState<HTMLElement | null>(null)
  const popupRef = useRef<Window | null>(null)

  const close = useCallback(() => {
    popupRef.current?.close()
    popupRef.current = null
    setPopup(null)
    setContainer(null)
  }, [])

  const open = useCallback(() => {
    if (popupRef.current && !popupRef.current.closed) { popupRef.current.focus(); return }
    const win = window.open('', 'presenter-view', 'width=440,height=720')
    if (!win) return // popup blocked by the browser

    win.document.title = title
    win.document.documentElement.className = document.documentElement.className
    if (document.documentElement.dataset.theme) {
      win.document.documentElement.dataset.theme = document.documentElement.dataset.theme
    }
    copyStyles(win.document)

    const root = win.document.createElement('div')
    win.document.body.style.margin = '0'
    win.document.body.appendChild(root)

    win.addEventListener('beforeunload', () => {
      popupRef.current = null
      setPopup(null)
      setContainer(null)
    })

    popupRef.current = win
    setPopup(win)
    setContainer(root)
  }, [title])

  // Close the popup if the opener component unmounts (e.g. navigating away from the presentation).
  useEffect(() => () => { popupRef.current?.close() }, [])

  return { popup, container, open, close }
}
