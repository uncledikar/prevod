import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import type { TranslationVariant } from '../types/models'

type Props = {
  open: boolean
  variants: TranslationVariant[]
  busy?: boolean
  error?: string | null
  onConfirm: (variants: TranslationVariant[]) => void
  onCancel: () => void
}

export function SaveWordModal({
  open,
  variants,
  busy = false,
  error = null,
  onConfirm,
  onCancel,
}: Props) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState<number[]>([])
  const [wasOpen, setWasOpen] = useState(false)

  if (open && !wasOpen) {
    setWasOpen(true)
    setSelected(variants.map((_, index) => index))
  } else if (!open && wasOpen) {
    setWasOpen(false)
  }

  if (!open) return null

  const chosen = selected
    .slice()
    .sort((a, b) => a - b)
    .map((index) => variants[index])
    .filter((variant): variant is TranslationVariant => !!variant)

  function toggle(index: number) {
    setSelected((current) =>
      current.includes(index) ? current.filter((item) => item !== index) : [...current, index],
    )
  }

  return createPortal(
    <div className="sheet" role="dialog" aria-modal="true" aria-label={t('saveModal.title')} onClick={onCancel}>
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <h2 className="section-title">{t('saveModal.title')}</h2>
          <button type="button" className="sheet-close" onClick={onCancel} aria-label={t('common.cancel')}>
            ×
          </button>
        </div>
        <p className="meta" style={{ margin: 0 }}>
          {t('saveModal.hint')}
        </p>
        <div className="stack" role="listbox" aria-multiselectable="true" aria-label={t('saveModal.title')}>
          {variants.map((variant, index) => {
            const active = selected.includes(index)
            return (
              <button
                key={`${variant.translation}-${index}`}
                type="button"
                role="option"
                aria-selected={active}
                className={`choice-option ${active ? 'is-selected' : ''}`}
                onClick={() => toggle(index)}
              >
                <span className="choice-mark" aria-hidden="true">
                  {active ? '●' : '○'}
                </span>
                <span>{variant.translation}</span>
              </button>
            )
          })}
        </div>
        {error ? (
          <p className="auth-error-inline" role="alert">
            {error}
          </p>
        ) : null}
        <div className="row equal-actions">
          <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || chosen.length === 0}
            onClick={() => chosen.length && onConfirm(chosen)}
          >
            {busy ? t('common.loading') : t('saveModal.confirm')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
