import { create } from 'zustand'
import type { Session, User } from '@supabase/supabase-js'
import { clearDictionaryCache } from '../api/dictionaryCache'
import { authRedirectTo, supabase } from '../lib/supabase'
import {
  clearPersistedSession,
  ensureAuthSession,
  readPersistedSession,
  rememberOfflineSession,
  restorePersistedSession,
} from '../api/auth'
import { clearCachedProfile, rememberUserProfile } from '../utils/profileCache'
import { clearUiSession } from '../utils/uiSession'
import { isOffline, withTimeout } from '../utils/network'
import { bumpData } from './dataStore'

const AUTH_BOOT_MS = 2500

function clearAllCaches() {
  clearDictionaryCache()
  clearCachedProfile()
  clearUiSession()
}

function sessionFromUnknown(session: Session | null | undefined): Session | null {
  return session?.user ? session : null
}

interface AuthState {
  session: Session | null
  user: User | null
  ready: boolean
  busy: boolean
  error: string | null
  init: () => Promise<void>
  signInWithGoogle: () => Promise<void>
  signOut: () => Promise<void>
  clearError: () => void
}

let explicitSignOut = false

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  user: null,
  ready: false,
  busy: false,
  error: null,

  init: async () => {
    const persisted = readPersistedSession()

    const applySession = (session: Session | null) => {
      if (session?.user) {
        rememberUserProfile(session.user)
        rememberOfflineSession(session)
      }
      set({ session, user: session?.user ?? null, ready: true })
    }

    if (persisted?.user && isOffline()) {
      applySession(restorePersistedSession() ?? persisted)
    } else {
      try {
        const session = await withTimeout(ensureAuthSession(), AUTH_BOOT_MS, 'auth boot timeout')
        applySession(sessionFromUnknown(session))
      } catch {
        try {
          const {
            data: { session },
          } = await supabase.auth.getSession()
          applySession(sessionFromUnknown(session) ?? restorePersistedSession())
        } catch {
          applySession(restorePersistedSession())
        }
      }
    }

    supabase.auth.onAuthStateChange((_event, next) => {
      if (!next) {
        if (!explicitSignOut) {
          const stored = restorePersistedSession()
          if (stored?.user) {
            rememberUserProfile(stored.user)
            set({ session: stored, user: stored.user })
            void ensureAuthSession().catch((error) => {
              console.error('Failed to restore auth session', error)
            })
            return
          }
          if (get().user && isOffline()) return
        }
        clearAllCaches()
        bumpData()
        set({ session: null, user: null })
        return
      }
      rememberUserProfile(next.user)
      rememberOfflineSession(next)
      set({ session: next, user: next.user ?? null })
    })
  },

  signInWithGoogle: async () => {
    set({ busy: true, error: null })
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: authRedirectTo(),
          skipBrowserRedirect: true,
        },
      })
      if (error) {
        set({ busy: false, error: error.message })
        return
      }
      if (data.url) {
        window.location.assign(data.url)
        return
      }
      set({ busy: false, error: 'Google sign-in did not return a redirect URL' })
    } catch (err) {
      set({
        busy: false,
        error: err instanceof Error ? err.message : 'Google sign-in failed',
      })
    }
  },

  signOut: async () => {
    set({ busy: true, error: null })
    explicitSignOut = true
    try {
      const { error } = await supabase.auth.signOut()
      if (error && !isOffline()) {
        explicitSignOut = false
        set({ busy: false, error: error.message })
        return
      }
    } catch (err) {
      if (!isOffline()) {
        explicitSignOut = false
        set({
          busy: false,
          error: err instanceof Error ? err.message : 'Sign out failed',
        })
        return
      }
    }
    clearPersistedSession()
    clearAllCaches()
    bumpData()
    set({ session: null, user: null, busy: false, error: null })
    explicitSignOut = false
  },

  clearError: () => set({ error: null }),
}))
