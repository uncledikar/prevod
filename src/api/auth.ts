import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { isOffline, withTimeout } from '../utils/network'

const SESSION_WAIT_MS = 2500
const OFFLINE_SESSION_KEY = 'prevod.offlineSession'

let bootSession = readSupabaseStoredSession() ?? readOfflineSessionBackup()

function parseStoredSession(raw: string | null): Session | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Session & { currentSession?: Session }
    const session = parsed?.access_token ? parsed : parsed?.currentSession
    if (session?.user?.id && session.refresh_token) return session
    return null
  } catch {
    return null
  }
}

function readSupabaseStoredSession(): Session | null {
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (!key || !key.startsWith('sb-') || !key.endsWith('-auth-token')) continue
      const session = parseStoredSession(localStorage.getItem(key))
      if (session) return session
    }
  } catch {
    /* ignore */
  }
  return null
}

function readOfflineSessionBackup(): Session | null {
  try {
    return parseStoredSession(localStorage.getItem(OFFLINE_SESSION_KEY))
  } catch {
    return null
  }
}

export function rememberOfflineSession(session: Session | null | undefined): void {
  if (!session?.user?.id || !session.refresh_token) return
  try {
    localStorage.setItem(OFFLINE_SESSION_KEY, JSON.stringify(session))
  } catch {
    /* ignore */
  }
}

export function readPersistedSession(): Session | null {
  return readSupabaseStoredSession() ?? readOfflineSessionBackup() ?? bootSession
}

export function readPersistedUser(): User | null {
  return readPersistedSession()?.user ?? null
}

export function restorePersistedSession(): Session | null {
  const session = readPersistedSession()
  if (!session) return null
  rememberOfflineSession(session)
  try {
    const key = supabaseStorageKey()
    if (key && !localStorage.getItem(key)) {
      localStorage.setItem(key, JSON.stringify(session))
    }
  } catch {
    /* ignore */
  }
  return session
}

/** Put the stored JWT back into the Supabase client so API calls are not anonymous. */
export async function ensureAuthSession(): Promise<Session> {
  try {
    const {
      data: { session },
    } = await withTimeout(supabase.auth.getSession(), SESSION_WAIT_MS, 'auth session timeout')
    if (session?.access_token && session.user?.id) return session
  } catch {
    /* try persisted tokens below */
  }

  const persisted = restorePersistedSession()
  if (!persisted?.access_token || !persisted.refresh_token) {
    throw new Error('Not authenticated')
  }

  const { data, error } = await supabase.auth.setSession({
    access_token: persisted.access_token,
    refresh_token: persisted.refresh_token,
  })
  if (error) throw error
  if (!data.session?.user?.id || !data.session.access_token) {
    throw new Error('Not authenticated')
  }
  rememberOfflineSession(data.session)
  return data.session
}

function supabaseStorageKey(): string | null {
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) return key
    }
  } catch {
    /* ignore */
  }
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  if (!url) return null
  try {
    const ref = new URL(url).hostname.split('.')[0]
    return ref ? `sb-${ref}-auth-token` : null
  } catch {
    return null
  }
}

export function clearPersistedSession(): void {
  try {
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (key && key.startsWith('sb-') && key.includes('-auth-token')) keys.push(key)
    }
    for (const key of keys) localStorage.removeItem(key)
    localStorage.removeItem(OFFLINE_SESSION_KEY)
    bootSession = null
  } catch {
    /* ignore */
  }
}

export async function requireUserId(): Promise<string> {
  if (isOffline()) {
    const persisted = readPersistedUser()
    if (persisted?.id) return persisted.id
    throw new Error('Not authenticated')
  }

  const session = await ensureAuthSession()
  return session.user.id
}

export function toEpochMs(value: string | null | undefined): number | null {
  if (!value) return null
  const ms = Date.parse(value)
  return Number.isFinite(ms) ? ms : null
}

export function toIso(ms: number): string {
  return new Date(ms).toISOString()
}
