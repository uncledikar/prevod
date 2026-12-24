import { LANGS, type Lang } from '../types/models'

export const LANG_LABELS: Record<Lang, string> = {
  ru: 'Русский',
  sr: 'Srpski',
  en: 'English',
  fr: 'Français',
  es: 'Español',
  zh: '中文',
  th: 'ไทย',
}

export const LANG_FLAGS: Record<Lang, string> = {
  ru: '🇷🇺',
  sr: '🇷🇸',
  en: '🇬🇧',
  fr: '🇫🇷',
  es: '🇪🇸',
  zh: '🇨🇳',
  th: '🇹🇭',
}

export function isLang(value: unknown): value is Lang {
  return typeof value === 'string' && (LANGS as readonly string[]).includes(value)
}

const STUDY_LANG_KEY = 'prevod.studyLang'
const TRANSLATE_LANG_KEY = 'prevod.translateLang'

export function defaultSourceLang(native: Lang): Lang {
  return native === 'en' ? 'ru' : 'en'
}

function readStoredLang(key: string): string | null {
  try {
    const local = localStorage.getItem(key)
    if (local) return local
    if (key !== STUDY_LANG_KEY) return null
    const session = sessionStorage.getItem(STUDY_LANG_KEY)
    if (session) {
      localStorage.setItem(STUDY_LANG_KEY, session)
      sessionStorage.removeItem(STUDY_LANG_KEY)
      return session
    }
  } catch {
    /* ignore */
  }
  return null
}

function writeStoredLang(key: string, lang: Lang): void {
  try {
    localStorage.setItem(key, lang)
    if (key === STUDY_LANG_KEY) sessionStorage.removeItem(STUDY_LANG_KEY)
  } catch {
    /* ignore */
  }
}

function resolveLang(raw: string | null, native: Lang): Lang {
  if (isLang(raw) && raw !== native) return raw
  return defaultSourceLang(native)
}

export function rememberStudyLang(lang: Lang): void {
  writeStoredLang(STUDY_LANG_KEY, lang)
}

export function lastStudyLang(native: Lang): Lang {
  return resolveLang(readStoredLang(STUDY_LANG_KEY), native)
}

export function rememberTranslateLang(lang: Lang): void {
  writeStoredLang(TRANSLATE_LANG_KEY, lang)
}

export function lastTranslateLang(native: Lang): Lang {
  const stored = readStoredLang(TRANSLATE_LANG_KEY)
  if (stored) return resolveLang(stored, native)
  return lastStudyLang(native)
}

export function rememberDictionaryLang(lang: Lang): void {
  rememberStudyLang(lang)
  rememberTranslateLang(lang)
}

export function capitalizeFirstWord(text: string): string {
  const trimmed = text.trim()
  const chars = [...trimmed]
  for (let i = 0; i < chars.length; i += 1) {
    if (/\p{L}/u.test(chars[i])) {
      chars[i] = chars[i].toLocaleUpperCase()
      break
    }
  }
  return chars.join('')
}

export function normalizeSourceText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLocaleLowerCase()
}

export function compareSourceText(a: string, b: string, lang: Lang): number {
  const locale = lang === 'sr' ? 'sr-Latn' : lang === 'zh' ? 'zh' : lang
  return a.localeCompare(b, locale, { sensitivity: 'base' })
}
