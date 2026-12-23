import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/authStore'
import { patchUiSession, readUiSession, sanitizeAppPath } from '../utils/uiSession'

function currentPath(pathname: string, search: string): string {
  return sanitizeAppPath(`${pathname}${search}`)
}

function saveScroll(userId: string, path: string): void {
  const session = readUiSession(userId)
  patchUiSession(userId, {
    scrollByPath: { ...(session?.scrollByPath ?? {}), [path]: window.scrollY },
  })
}

export function SessionKeeper() {
  const location = useLocation()
  const navigate = useNavigate()
  const userId = useAuthStore((s) => s.user?.id)
  const restored = useRef(false)
  const pendingRestore = useRef<string | null>(null)
  const path = currentPath(location.pathname, location.search)

  useLayoutEffect(() => {
    if (!userId || restored.current) return
    restored.current = true
    const saved = readUiSession(userId)?.path
    if (path === '/' && saved && saved !== '/') {
      pendingRestore.current = saved
      navigate(saved, { replace: true })
      return
    }
    patchUiSession(userId, { path })
  }, [navigate, path, userId])

  useEffect(() => {
    if (!userId || !restored.current) return
    if (pendingRestore.current) {
      if (path !== pendingRestore.current) return
      pendingRestore.current = null
    }
    patchUiSession(userId, { path })
    const y = readUiSession(userId)?.scrollByPath?.[path]
    if (typeof y === 'number') {
      requestAnimationFrame(() => window.scrollTo(0, y))
    }
  }, [path, userId])

  useEffect(() => {
    if (!userId) return

    const persist = () => saveScroll(userId, path)
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') persist()
    }

    window.addEventListener('pagehide', persist)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      persist()
      window.removeEventListener('pagehide', persist)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [path, userId])

  return null
}
