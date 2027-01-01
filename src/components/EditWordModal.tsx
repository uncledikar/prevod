import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import type { StudyItem } from '../types/models'
import { createId } from '../utils/id'

export type EditVariant = {
  id: string
  translation: string
  transcription: string
  examples: string
}

export type EditWordValue = {
  word: string
  variants: EditVariant[]
}

type Props = {
  open: boolean
  item: StudyItem | null
  busy?: boolean
  error?: string | null
  onSave: (value: EditWordValue) => void
  onClose: () => void
}

function fromItem(item: StudyItem): EditWordValue {
  return {
    word: item.entry.sourceText,
    variants: item.translations.map((tr) => ({
      id: tr.id,
      translation: tr.translationText,
      transcription: tr.explanation ?? '',
      examples: tr.examples.join('\n'),
    })),
  }
}

export function EditWordModal({ open, item, busy = false, error, onSave, onClose }: Props) {
  const { t } = useTranslation()
  const [value, setValue] = useState<EditWordValue>({ word: '', variants: [] })
  const [wasOpen, setWasOpen] = useState(false)

  if (open && !wasOpen && item) {
    setWasOpen(true)
    setValue(fromItem(item))
  } else if (!open && wasOpen) {
    setWasOpen(false)
  }

  if (!open || !item) return null

  const valid = value.word.trim() && value.variants.some((variant) => variant.translation.trim())

  function updateVariant(index: number, patch: Partial<EditVariant>) {
    setValue((current) => ({
      ...current,
      variants: current.variants.map((variant, i) => (i === index ? { ...variant, ...patch } : variant)),
    }))
  }

  return createPortal(
    <div className="sheet" role="dialog" aria-modal="true" aria-label={t('dict.edit')} onClick={onClose}>
      <form
        className="sheet-panel"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          if (valid && !busy) onSave(value)
        }}
      >
        <div className="sheet-header">
          <h2 className="section-title">{t('dict.edit')}</h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label={t('common.cancel')}>
            ×
          </button>
        </div>
        <div className="field sheet-field">
          <label htmlFor="edit-word">{t('dict.word')}</label>
          <input id="edit-word" value={value.word} onChange={(e) => setValue({ ...value, word: e.target.value })} />
        </div>
        {value.variants.map((variant, index) => (
          <div key={variant.id} className="edit-variant">
            <div className="field sheet-field">
              <label htmlFor={`edit-tr-${index}`}>{t('dict.translation')}</label>
              <input
                id={`edit-tr-${index}`}
                value={variant.translation}
                onChange={(e) => updateVariant(index, { translation: e.target.value })}
              />
            </div>
            <div className="field sheet-field">
              <label htmlFor={`edit-tc-${index}`}>{t('dict.transcription')}</label>
              <input
                id={`edit-tc-${index}`}
                value={variant.transcription}
                onChange={(e) => updateVariant(index, { transcription: e.target.value })}
              />
            </div>
            <div className="field sheet-field">
              <label htmlFor={`edit-ex-${index}`}>{t('dict.examples')}</label>
              <textarea
                id={`edit-ex-${index}`}
                value={variant.examples}
                rows={2}
                onChange={(e) => updateVariant(index, { examples: e.target.value })}
              />
            </div>
            {value.variants.length > 1 ? (
              <button
                type="button"
                className="text-action"
                onClick={() =>
                  setValue((current) => ({
                    ...current,
                    variants: current.variants.filter((_, i) => i !== index),
                  }))
                }
              >
                {t('dict.removeTranslation')}
              </button>
            ) : null}
          </div>
        ))}
        <button
          type="button"
          className="btn btn-secondary btn-block"
          onClick={() =>
            setValue((current) => ({
              ...current,
              variants: [...current.variants, { id: createId(), translation: '', transcription: '', examples: '' }],
            }))
          }
        >
          {t('dict.addTranslation')}
        </button>
        {error ? (
          <p className="auth-error-inline" role="alert" style={{ margin: 0 }}>
            {error}
          </p>
        ) : null}
        <button type="submit" className="btn btn-primary btn-block" disabled={busy || !valid}>
          {t('common.save')}
        </button>
      </form>
    </div>,
    document.body,
  )
}
