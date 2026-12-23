import type { TranslationRequest, TranslationResult } from '../types/models'

/**
 * Swap this implementation when an AI subscription is available.
 * The UI never talks to a vendor SDK directly.
 */
export type TranslationProvider = {
  id: string
  /** False in MVP: the user types the translation instead of calling a model. */
  automatic: boolean
  translate(request: TranslationRequest): Promise<TranslationResult>
}
