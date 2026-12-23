import type { TranslationProvider } from './types'

/** MVP stand-in: no network call. The translate screen collects variants by hand. */
export const manualTranslationProvider: TranslationProvider = {
  id: 'manual',
  automatic: false,
  async translate() {
    return { variants: [], provider: 'manual' }
  },
}
