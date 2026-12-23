import type { TranslationRequest, TranslationResult, TranslationVariant } from '../types/models'
import type { TranslationProvider } from './types'

const MAX_VARIANTS = 10

function asVariants(value: unknown): TranslationVariant[] {
  if (!Array.isArray(value)) return []
  const variants: TranslationVariant[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    const translation = typeof row.translation === 'string' ? row.translation.trim() : ''
    if (!translation) continue
    const explanation = typeof row.explanation === 'string' ? row.explanation.trim() : undefined
    const examples = Array.isArray(row.examples)
      ? row.examples.filter((ex): ex is string => typeof ex === 'string' && ex.trim().length > 0)
      : undefined
    variants.push({ translation, explanation, examples })
    if (variants.length >= MAX_VARIANTS) break
  }
  return variants
}

/**
 * Ready-made HTTP adapter. Point VITE_TRANSLATION_API_URL at a backend proxy
 * that holds the vendor secret and returns:
 * { variants: [{ translation, explanation?, examples? }] }
 *
 * Expected prompt contract for the future model:
 * - stay close to the original meaning
 * - respect gender, number, person, and the optional user context
 * - return every suitable translation, at most 10
 * - no dialogue, only the translation payload
 */
export function createHttpTranslationProvider(endpoint: string): TranslationProvider {
  return {
    id: 'http',
    automatic: true,
    async translate(request: TranslationRequest): Promise<TranslationResult> {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: request.text,
          sourceLang: request.sourceLang,
          targetLang: request.targetLang,
          context: request.context ?? '',
          maxVariants: MAX_VARIANTS,
        }),
      })
      if (!response.ok) {
        throw new Error(`Translation API failed (${response.status})`)
      }
      const payload = (await response.json()) as { variants?: unknown }
      const variants = asVariants(payload.variants)
      if (variants.length === 0) {
        throw new Error('Translation API returned no variants')
      }
      return { variants, provider: 'http' }
    },
  }
}
