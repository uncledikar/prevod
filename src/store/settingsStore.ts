import { create } from 'zustand'
import i18n, { detectLanguage, type AppLanguage, SUPPORTED_LANGUAGES } from '../i18n'
import { getSettings, upsertSettings } from '../api/settings'
import { useAuthStore } from './authStore'
import { isOffline } from '../utils/network'

type Theme = 'light' | 'dark'

interface SettingsState {
  theme: Theme
  language: AppLanguage
  ready: boolean
  init: () => Promise<void>
  setTheme: (theme: Theme) => Promise<void>
  toggleTheme: () => Promise<void>
  setLanguage: (language: AppLanguage) => Promise<void>
}

const CACHE_KEY = 'prevod.settings'
const PENDING_KEY = 'prevod.pendingSettings'

type Prefs = {
  theme: Theme
  language: AppLanguage
}

function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark'
}

function isLanguage(value: unknown): value is AppLanguage {
  return typeof value === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(value)
}

function readCache(): Partial<Prefs> {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return {}
    const row = JSON.parse(raw) as Record<string, unknown>
    return {
      theme: isTheme(row.theme) ? row.theme : undefined,
      language: isLanguage(row.language) ? row.language : undefined,
    }
  } catch {
    return {}
  }
}

function writeCache(prefs: Prefs): void {
  localStorage.setItem(CACHE_KEY, JSON.stringify(prefs))
}

let memoryPending: Partial<Prefs> | null = null

function readPending(): Partial<Prefs> | null {
  if (memoryPending) return memoryPending
  try {
    const raw = localStorage.getItem(PENDING_KEY)
    if (!raw) return null
    const row = JSON.parse(raw) as Record<string, unknown>
    const prefs: Partial<Prefs> = {}
    if (isTheme(row.theme)) prefs.theme = row.theme
    if (isLanguage(row.language)) prefs.language = row.language
    if (prefs.theme || prefs.language) {
      memoryPending = prefs
      return prefs
    }
    return null
  } catch {
    return null
  }
}

function writePending(prefs: Prefs): void {
  memoryPending = prefs
  localStorage.setItem(PENDING_KEY, JSON.stringify(prefs))
  writeCache(prefs)
}

function clearPending(): void {
  memoryPending = null
  localStorage.removeItem(PENDING_KEY)
  try {
    sessionStorage.removeItem(PENDING_KEY)
  } catch {
    /* ignore */
  }
}

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#10151c' : '#1b4f72')
  }
}

async function applyLanguage(language: AppLanguage) {
  document.documentElement.lang = language === 'sr' ? 'sr-Latn' : language
  await i18n.changeLanguage(language)
}

function systemTheme(): Theme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function isSignedIn(): boolean {
  return !!useAuthStore.getState().user
}

async function saveToDb(prefs: Prefs): Promise<void> {
  await upsertSettings({ theme: prefs.theme, language: prefs.language })
}

export function bootstrapLocalSettings(): Prefs {
  const pending = readPending()
  const cache = readCache()
  const prefs: Prefs = {
    theme: pending?.theme ?? cache.theme ?? systemTheme(),
    language: pending?.language ?? cache.language ?? detectLanguage(),
  }
  applyTheme(prefs.theme)
  void applyLanguage(prefs.language)
  writeCache(prefs)
  return prefs
}

const boot = bootstrapLocalSettings()

export const useSettingsStore = create<SettingsState>((set, get) => ({
  theme: boot.theme,
  language: boot.language,
  ready: false,

  init: async () => {
    set({ ready: false })
    const pending = readPending()

    if (isOffline()) {
      const prefs: Prefs = {
        theme: pending?.theme ?? get().theme,
        language: pending?.language ?? get().language,
      }
      applyTheme(prefs.theme)
      await applyLanguage(prefs.language)
      writeCache(prefs)
      set({ ...prefs, ready: true })
      return
    }

    try {
      const remote = await getSettings()
      let prefs: Prefs

      if (pending?.language || pending?.theme) {
        prefs = {
          theme: pending.theme ?? remote?.theme ?? get().theme,
          language: pending.language ?? (isLanguage(remote?.language) ? remote.language : get().language),
        }
        await saveToDb(prefs)
        clearPending()
      } else if (remote) {
        prefs = {
          theme: remote.theme,
          language: isLanguage(remote.language) ? remote.language : get().language,
        }
        if (!isLanguage(remote.language)) {
          await saveToDb(prefs)
        }
      } else {
        prefs = { theme: get().theme, language: get().language }
        await saveToDb(prefs)
      }

      applyTheme(prefs.theme)
      await applyLanguage(prefs.language)
      writeCache(prefs)
      set({ ...prefs, ready: true })
    } catch (error) {
      console.error('Settings init failed', error)
      const prefs: Prefs = {
        theme: pending?.theme ?? get().theme,
        language: pending?.language ?? get().language,
      }
      applyTheme(prefs.theme)
      await applyLanguage(prefs.language)
      writeCache(prefs)
      set({ ...prefs, ready: true })
    }
  },

  setTheme: async (theme) => {
    applyTheme(theme)
    const prefs: Prefs = { theme, language: get().language }
    set({ theme })
    if (isSignedIn()) {
      clearPending()
      writeCache(prefs)
      await saveToDb(prefs)
      return
    }
    writePending(prefs)
  },

  toggleTheme: async () => {
    const next = get().theme === 'light' ? 'dark' : 'light'
    await get().setTheme(next)
  },

  setLanguage: async (language) => {
    await applyLanguage(language)
    const prefs: Prefs = { theme: get().theme, language }
    set({ language })
    if (isSignedIn()) {
      clearPending()
      writeCache(prefs)
      await saveToDb(prefs)
      return
    }
    writePending(prefs)
  },
}))
