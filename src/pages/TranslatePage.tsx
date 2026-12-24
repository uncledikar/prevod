import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getTranslationProvider } from '../ai/provider'
import { saveWordToDictionary } from '../api/dictionaries'
import { LangSelect } from '../components/LangSelect'
import { PageShell } from '../components/AppHeader'
import { SaveWordModal } from '../components/SaveWordModal'
import { useAuthStore } from '../store/authStore'
import { useSettingsStore } from '../store/settingsStore'
import type { Lang, TranslationVariant } from '../types/models'
import { defaultSourceLang, lastTranslateLang, rememberTranslateLang } from '../utils/languages'
import { patchUiSession, readTranslateUi, type TranslateDraftVariant } from '../utils/uiSession'

const MAX_VARIANTS = 10

type DraftVariant = TranslateDraftVariant

function emptyDraft(): DraftVariant {
  return { translation: '', explanation: '', example: '', explanationOpen: false, exampleOpen: false }
}

function formatSaveError(err: unknown): string {
  if (!err || typeof err !== 'object') {
    return err instanceof Error ? err.message : ''
  }
  const row = err as { code?: unknown; message?: unknown; hint?: unknown; details?: unknown }
  return [row.code, row.message, row.hint, row.details]
    .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
    .join(' — ')
}

function toVariants(drafts: DraftVariant[]): TranslationVariant[] {
  return drafts
    .map((draft) => ({
      translation: draft.translation.trim(),
      explanation: draft.explanation.trim() || undefined,
      examples: draft.example.trim() ? [draft.example.trim()] : undefined,
    }))
    .filter((item) => item.translation)
    .slice(0, MAX_VARIANTS)
}

export function TranslatePage() {
  const { t } = useTranslation()
  const nativeLang = useSettingsStore((s) => s.language)
  const userId = useAuthStore((s) => s.user?.id)
  const provider = useMemo(() => getTranslationProvider(), [])
  const restored = readTranslateUi(userId)

  const [pickedLang, setPickedLang] = useState<Lang>(() => lastTranslateLang(nativeLang))
  const sourceLang = pickedLang === nativeLang ? defaultSourceLang(nativeLang) : pickedLang

  useEffect(() => {
    rememberTranslateLang(sourceLang)
  }, [sourceLang])

  const [text, setText] = useState(() => restored?.text ?? '')
  const [context, setContext] = useState(() => restored?.context ?? '')
  const [contextOpen, setContextOpen] = useState(() => restored?.contextOpen ?? false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [manualOpen, setManualOpen] = useState(() => restored?.manualOpen ?? false)
  const [drafts, setDrafts] = useState<DraftVariant[]>(() => restored?.drafts ?? [emptyDraft()])
  const [variants, setVariants] = useState<TranslationVariant[]>(() => restored?.variants ?? [])
  const [saveOpen, setSaveOpen] = useState(() => restored?.saveOpen ?? false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!userId) return
    patchUiSession(userId, {
      translate: {
        text,
        context,
        contextOpen,
        manualOpen,
        drafts,
        variants,
        saveOpen,
      },
    })
  }, [userId, text, context, contextOpen, manualOpen, drafts, variants, saveOpen])

  const canSave = variants.length > 0 && sourceLang !== nativeLang

  async function runTranslate() {
    const source = text.trim()
    if (!source) return
    setBusy(true)
    setError(null)
    setSaved(false)
    try {
      if (!provider.automatic) {
        setManualOpen(true)
        setVariants([])
        return
      }
      const result = await provider.translate({
        text: source,
        sourceLang,
        targetLang: nativeLang,
        context: context.trim() || undefined,
      })
      setVariants(result.variants.slice(0, MAX_VARIANTS))
      setManualOpen(false)
    } catch (err) {
      console.error(err)
      setError(t('translate.providerError'))
    } finally {
      setBusy(false)
    }
  }

  function applyManual() {
    const next = toVariants(drafts)
    if (next.length === 0) return
    setVariants(next)
    setManualOpen(false)
  }

  function resetTranslateForm() {
    setText('')
    setContext('')
    setContextOpen(false)
    setDrafts([emptyDraft()])
    setManualOpen(false)
    setVariants([])
    setSaved(false)
    setError(null)
    setSaveError(null)
    setSaveOpen(false)
  }

  async function confirmSave(nextVariants: TranslationVariant[]) {
    setBusy(true)
    setSaveError(null)
    try {
      await saveWordToDictionary({
        nativeLang,
        sourceLang,
        sourceText: text,
        variants: nextVariants,
      })
      resetTranslateForm()
    } catch (err) {
      console.error(err)
      const detail = formatSaveError(err)
      const needsRelogin = /42501/.test(detail) && /TO anon/i.test(detail)
      setSaveError(
        needsRelogin
          ? `${t('saveModal.sessionLost')} ${detail}`.trim()
          : `${t('saveModal.saveFailed')} ${detail}`.trim(),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <PageShell title={t('translate.title')}>
      <div className="source-row">
        <span className="source-row-label">{t('translate.from')}</span>
        <LangSelect
          id="source-lang"
          value={sourceLang}
          onChange={(lang) => {
            setPickedLang(lang)
            rememberTranslateLang(lang)
            setSaved(false)
          }}
        />
      </div>

      <div className="field">
        <label className="sr-only" htmlFor="source-text">
          {t('translate.source')}
        </label>
        <textarea
          id="source-text"
          value={text}
          placeholder={t('translate.source')}
          onChange={(e) => {
            setText(e.target.value)
            setSaved(false)
          }}
          rows={4}
        />
      </div>

      <button
        type="button"
        className={`context-toggle ${contextOpen ? 'is-open' : ''}`}
        aria-expanded={contextOpen}
        onClick={() => setContextOpen((open) => !open)}
      >
        {t('translate.context')}
      </button>
      {contextOpen ? (
        <div className="field">
          <label className="sr-only" htmlFor="context">
            {t('translate.context')}
          </label>
          <textarea
            id="context"
            value={context}
            placeholder={t('translate.contextHint')}
            onChange={(e) => setContext(e.target.value)}
            rows={3}
          />
        </div>
      ) : null}

      <button
        type="button"
        className="btn btn-primary btn-block"
        disabled={busy || !text.trim()}
        onClick={() => void runTranslate()}
      >
        {t('translate.action')}
      </button>

      {error ? (
        <p className="auth-error-inline" role="alert">
          {error}
        </p>
      ) : null}

      {manualOpen ? (
        <section className="card result-card">
          <h2 className="card-title">{t('translate.manualTitle')}</h2>
          <p className="meta">{t('translate.manualHint')}</p>
          {drafts.map((draft, index) => (
            <div key={index} className="variant-editor">
              <div className="field">
                <label htmlFor={`variant-${index}`}>{t('translate.variant')}</label>
                <input
                  id={`variant-${index}`}
                  value={draft.translation}
                  onChange={(e) => {
                    const next = [...drafts]
                    next[index] = { ...draft, translation: e.target.value }
                    setDrafts(next)
                  }}
                />
              </div>
              <button
                type="button"
                className={`context-toggle ${draft.explanationOpen ? 'is-open' : ''}`}
                aria-expanded={draft.explanationOpen}
                onClick={() => {
                  const next = [...drafts]
                  next[index] = { ...draft, explanationOpen: !draft.explanationOpen }
                  setDrafts(next)
                }}
              >
                {t('translate.explanation')}
              </button>
              {draft.explanationOpen ? (
                <div className="field">
                  <label className="sr-only" htmlFor={`expl-${index}`}>
                    {t('translate.explanation')}
                  </label>
                  <input
                    id={`expl-${index}`}
                    value={draft.explanation}
                    onChange={(e) => {
                      const next = [...drafts]
                      next[index] = { ...draft, explanation: e.target.value }
                      setDrafts(next)
                    }}
                  />
                </div>
              ) : null}
              <button
                type="button"
                className={`context-toggle ${draft.exampleOpen ? 'is-open' : ''}`}
                aria-expanded={draft.exampleOpen}
                onClick={() => {
                  const next = [...drafts]
                  next[index] = { ...draft, exampleOpen: !draft.exampleOpen }
                  setDrafts(next)
                }}
              >
                {t('translate.example')}
              </button>
              {draft.exampleOpen ? (
                <div className="field">
                  <label className="sr-only" htmlFor={`ex-${index}`}>
                    {t('translate.example')}
                  </label>
                  <input
                    id={`ex-${index}`}
                    value={draft.example}
                    onChange={(e) => {
                      const next = [...drafts]
                      next[index] = { ...draft, example: e.target.value }
                      setDrafts(next)
                    }}
                  />
                </div>
              ) : null}
            </div>
          ))}
          {drafts.length < MAX_VARIANTS ? (
            <button
              type="button"
              className="btn btn-secondary btn-block"
              onClick={() => setDrafts([...drafts, emptyDraft()])}
            >
              {t('translate.addVariant')}
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-primary btn-block manual-apply"
            disabled={toVariants(drafts).length === 0}
            onClick={applyManual}
          >
            {t('translate.applyManual')}
          </button>
        </section>
      ) : null}

      <section className="result-pane">
        <h2 className="section-title">{t('translate.result')}</h2>
        {variants.length === 0 ? (
          <p className="meta">{t('translate.emptyResult')}</p>
        ) : (
          <div className="stack">
            {variants.map((variant, index) => (
              <article key={`${variant.translation}-${index}`} className="card">
                <h3 className="card-title">{variant.translation}</h3>
                {variant.explanation ? <p className="meta">{variant.explanation}</p> : null}
                {variant.examples?.length ? (
                  <ul className="example-list">
                    {variant.examples.map((example) => (
                      <li key={example}>{example}</li>
                    ))}
                  </ul>
                ) : null}
              </article>
            ))}
            {sourceLang === nativeLang ? (
              <p className="meta">{t('translate.sameLang')}</p>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-block"
                disabled={!canSave || busy}
                onClick={() => {
                  setSaveError(null)
                  setSaveOpen(true)
                }}
              >
                {t('translate.addToDict')}
              </button>
            )}
            {saved ? <p className="meta">{t('translate.saved')}</p> : null}
          </div>
        )}
      </section>

      <SaveWordModal
        open={saveOpen}
        variants={variants}
        busy={busy}
        error={saveError}
        onCancel={() => {
          setSaveOpen(false)
          setSaveError(null)
        }}
        onConfirm={(nextVariants) => void confirmSave(nextVariants)}
      />
    </PageShell>
  )
}
