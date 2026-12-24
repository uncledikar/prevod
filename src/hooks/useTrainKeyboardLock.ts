import { useEffect } from 'react'

const SETTLE_MS = 420
const SETTLE_MAX_MS = 900
const USER_SCROLL_MS = 900
const PIN_MS = 450
const MOVE_PX = 8

function currentScrollY(): number {
  return window.scrollY || document.documentElement.scrollTop || 0
}

export function useTrainKeyboardLock(active: boolean): void {
  useEffect(() => {
    if (!active) return

    let lockedY: number | null = null
    let settling = false
    let restoring = false
    let userUntil = 0
    let settleTimer = 0
    let settleStarted = 0
    let pinUntil = 0
    let pinFrame = 0
    let touchStartY = 0
    let touchMoved = false

    const isUserScroll = () => Date.now() < userUntil

    const markUserScroll = () => {
      userUntil = Date.now() + USER_SCROLL_MS
    }

    const capture = () => {
      lockedY = currentScrollY()
      settling = false
      settleStarted = 0
    }

    const scheduleCapture = () => {
      settling = true
      if (!settleStarted) settleStarted = Date.now()
      window.clearTimeout(settleTimer)
      const remaining = Math.max(0, SETTLE_MAX_MS - (Date.now() - settleStarted))
      settleTimer = window.setTimeout(capture, Math.min(SETTLE_MS, remaining || SETTLE_MS))
    }

    const restore = () => {
      if (lockedY == null || settling || restoring || isUserScroll()) return
      if (Math.abs(currentScrollY() - lockedY) < 1) return
      restoring = true
      window.scrollTo(0, lockedY)
      restoring = false
    }

    const pin = () => {
      restore()
      if (Date.now() < pinUntil) {
        pinFrame = window.requestAnimationFrame(pin)
      } else {
        pinFrame = 0
      }
    }

    const startPin = () => {
      pinUntil = Date.now() + PIN_MS
      if (!pinFrame) pinFrame = window.requestAnimationFrame(pin)
    }

    const armFromField = (target: EventTarget | null) => {
      if ((target as HTMLElement | null)?.id !== 'train-answer') return
      scheduleCapture()
    }

    const onFocusIn = (event: FocusEvent) => {
      armFromField(event.target)
    }

    const onFocusOut = (event: FocusEvent) => {
      if ((event.target as HTMLElement | null)?.id !== 'train-answer') return
      if (lockedY == null) capture()
      startPin()
    }

    const onPointerDown = (event: PointerEvent) => {
      armFromField(event.target)
    }

    const onScroll = () => {
      if (isUserScroll()) {
        if (lockedY != null && !settling) lockedY = currentScrollY()
        return
      }
      restore()
    }

    const onViewportChange = () => {
      if (settling) {
        scheduleCapture()
        return
      }
      startPin()
    }

    const onTouchStart = (event: TouchEvent) => {
      touchStartY = event.touches[0]?.clientY ?? 0
      touchMoved = false
    }

    const onTouchMove = (event: TouchEvent) => {
      const y = event.touches[0]?.clientY ?? touchStartY
      if (Math.abs(y - touchStartY) > MOVE_PX) {
        touchMoved = true
        markUserScroll()
      }
    }

    const onTouchEnd = () => {
      if (touchMoved) markUserScroll()
      touchMoved = false
    }

    const onWheel = () => {
      markUserScroll()
    }

    if (document.activeElement?.id === 'train-answer') scheduleCapture()

    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.visualViewport?.addEventListener('resize', onViewportChange)
    window.visualViewport?.addEventListener('scroll', onViewportChange)
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    window.addEventListener('touchend', onTouchEnd, { passive: true })
    window.addEventListener('touchcancel', onTouchEnd, { passive: true })
    window.addEventListener('wheel', onWheel, { passive: true })

    return () => {
      window.clearTimeout(settleTimer)
      if (pinFrame) window.cancelAnimationFrame(pinFrame)
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('scroll', onScroll)
      window.visualViewport?.removeEventListener('resize', onViewportChange)
      window.visualViewport?.removeEventListener('scroll', onViewportChange)
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('touchend', onTouchEnd)
      window.removeEventListener('touchcancel', onTouchEnd)
      window.removeEventListener('wheel', onWheel)
    }
  }, [active])
}
