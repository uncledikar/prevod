import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

type Props = {
  open: boolean
  word: string
  inStudy: boolean
  onExcludeToggle: () => void
  onDelete: () => void
  onClose: () => void
}

export function WordActionsModal({
  open,
  word,
  inStudy,
  onExcludeToggle,
  onDelete,
  onClose,
}: Props) {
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
        <div className="stack">
          <button type="button" className="btn btn-secondary btn-block" onClick={onExcludeToggle}>
            {inStudy ? t('dict.exclude') : t('dict.include')}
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
