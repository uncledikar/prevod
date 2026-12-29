import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import type { Training } from '../types/models'

type Props = {
  open: boolean
  word: string
  trainings: Training[]
  memberOf: string[]
  busy?: boolean
  error?: string | null
  onAdd: (trainingId: string) => void
  onCreate: (name: string) => void
  onClose: () => void
}

export function AddToTrainingModal({
  open,
  word,
  trainings,
  memberOf,
  busy = false,
  error,
  onAdd,
  onCreate,
  onClose,
}: Props) {
  const { t } = useTranslation()
  const [trainingId, setTrainingId] = useState('')
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [wasOpen, setWasOpen] = useState(false)
  const [hasTrainings, setHasTrainings] = useState(false)

  if (open && !wasOpen) {
    setWasOpen(true)
    setHasTrainings(trainings.length > 0)
    const free = trainings.find((training) => !memberOf.includes(training.id))
    setTrainingId((free ?? trainings[0])?.id ?? '')
    setCreating(false)
    setName('')
  } else if (!open && wasOpen) {
    setWasOpen(false)
  }

  if (!open) return null

  const picked = trainings.some((training) => training.id === trainingId) ? trainingId : (trainings[0]?.id ?? '')
  const canSubmit = !busy && (creating ? !!name.trim() : !!picked)

  function submit() {
    if (!canSubmit) return
    if (creating) onCreate(name)
    else onAdd(picked)
  }

  return createPortal(
    <div className="sheet" role="dialog" aria-modal="true" aria-label={t('dict.addToTraining')} onClick={onClose}>
      <form
        className="sheet-panel"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div className="sheet-header">
          <h2 className="section-title">{word}</h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label={t('common.cancel')}>
            ×
          </button>
        </div>
        {hasTrainings ? (
          <div className="field sheet-field">
            <label htmlFor="training-pick">{t('dict.pickTraining')}</label>
            <select
              id="training-pick"
              className="lang-select"
              value={creating ? '' : picked}
              onChange={(e) => {
                setTrainingId(e.target.value)
                setCreating(false)
              }}
            >
              {creating ? (
                <option value="" hidden>
                  {t('dict.createTraining')}
                </option>
              ) : null}
              {trainings.map((training) => (
                <option key={training.id} value={training.id}>
                  {training.name}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <p className="meta" style={{ margin: 0 }}>
            {t('dict.noTrainings')}
          </p>
        )}
        {creating ? (
          <div className="field sheet-field">
            <label htmlFor="training-name">{t('dict.trainingName')}</label>
            <input id="training-name" value={name} autoFocus maxLength={80} onChange={(e) => setName(e.target.value)} />
          </div>
        ) : null}
        {error ? (
          <p className="auth-error-inline" role="alert" style={{ margin: 0 }}>
            {error}
          </p>
        ) : null}
        {creating ? (
          <button type="submit" className="btn btn-primary btn-block" disabled={!canSubmit}>
            {t('dict.createTraining')}
          </button>
        ) : (
          <>
            {hasTrainings ? (
              <button type="submit" className="btn btn-primary btn-block" disabled={!canSubmit}>
                {t('dict.addWord')}
              </button>
            ) : null}
            <button
              type="button"
              className={`btn ${hasTrainings ? 'btn-secondary' : 'btn-primary'} btn-block`}
              disabled={busy}
              onClick={() => setCreating(true)}
            >
              {t('dict.createTraining')}
            </button>
          </>
        )}
      </form>
    </div>,
    document.body,
  )
}
