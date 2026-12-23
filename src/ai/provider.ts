import { createHttpTranslationProvider } from './httpProvider'
import { manualTranslationProvider } from './manualProvider'
import type { TranslationProvider } from './types'

export function getTranslationProvider(): TranslationProvider {
  const endpoint = import.meta.env.VITE_TRANSLATION_API_URL?.trim()
  if (endpoint) return createHttpTranslationProvider(endpoint)
  return manualTranslationProvider
}
