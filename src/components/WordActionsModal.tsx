import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import type { Training } from '../types/models'

type Props = {
  open: boolean
  word: string
  trainings: Training[]
  onAdd: () => void
  onDelete: () => void
  onClose: () => void
}

export function WordActionsModal({ open, word, trainings, onAdd, onDelete, onClose }: Props) {
  const { t } = useTranslation()
  if (!open) return null

  return createPortal(
    <div className="sheet" role="dialog" aria-modal="true" aria-label={word} onClick={onClose}>
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <h2 className="section-title">{word}</h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label={t('common.cancel')}>
            ×
          </button>
        </div>
        {trainings.length ? (
          <p className="meta" style={{ margin: 0 }}>
            {t('dict.inTrainings', { names: trainings.map((training) => training.name).join(', ') })}
          </p>
        ) : (
          <p className="meta" style={{ margin: 0 }}>
            {t('dict.noTraining')}
          </p>
        )}
        <div className="stack">
          <button type="button" className="btn btn-primary btn-block" onClick={onAdd}>
            {t('dict.addToTraining')}
          </button>
          <button type="button" className="btn btn-danger btn-block" onClick={onDelete}>
            {t('dict.delete')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
