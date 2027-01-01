import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  addEntryToTraining,
  createTraining,
  deleteEntry,
  trainingsForDictionary,
  trainingsForEntry,
  updateDictionaryWord,
} from '../api/dictionaries'
import { useDataStore } from '../store/dataStore'
import type { StudyItem } from '../types/models'
import { AddToTrainingModal } from './AddToTrainingModal'
import { ConfirmDialog } from './ConfirmDialog'
import { EditWordModal, type EditWordValue } from './EditWordModal'
import { WordActionsModal } from './WordActionsModal'

type Props = {
  item: StudyItem | null
  onClose: () => void
}

export function WordManager({ item, onClose }: Props) {
  const { t } = useTranslation()
  useDataStore((s) => s.revision)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editError, setEditError] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)

  async function saveEdit(value: EditWordValue) {
    if (!item) return
    setBusy(true)
    setEditError(null)
    try {
      await updateDictionaryWord({
        entryId: item.entry.id,
        sourceText: value.word,
        variants: value.variants.map((variant) => ({
          id: variant.id,
          translation: variant.translation,
          transcription: variant.transcription,
          examples: variant.examples.split('\n'),
        })),
      })
      setEditing(false)
    } catch (err) {
      console.error('Word edit failed', err)
      setEditError(err instanceof Error && err.message === 'duplicate' ? t('dict.duplicate') : t('dict.editFailed'))
    } finally {
      setBusy(false)
    }
  }

  async function run(task: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await task()
      onClose()
      setAdding(false)
    } catch (err) {
      console.error('Training update failed', err)
      setError(t('dict.trainingFailed'))
    } finally {
      setBusy(false)
    }
  }

  const memberships = item ? trainingsForEntry(item.entry.id) : []

  return (
    <>
      <WordActionsModal
        open={!!item && !adding && !editing}
        word={item?.entry.sourceText ?? ''}
        translations={item?.translations ?? []}
        trainings={memberships}
        onClose={onClose}
        onEdit={() => {
          setEditError(null)
          setEditing(true)
        }}
        onAdd={() => {
          setError(null)
          setAdding(true)
        }}
        onDelete={() => {
          if (!item) return
          setDeleteId(item.entry.id)
          onClose()
        }}
      />
      <EditWordModal
        open={!!item && editing}
        item={item}
        busy={busy}
        error={editError}
        onClose={() => setEditing(false)}
        onSave={(value) => void saveEdit(value)}
      />
      <AddToTrainingModal
        open={!!item && adding}
        word={item?.entry.sourceText ?? ''}
        trainings={item ? trainingsForDictionary(item.dictionary.id) : []}
        memberOf={memberships.map((training) => training.id)}
        busy={busy}
        error={error}
        onClose={() => setAdding(false)}
        onAdd={(trainingId) => {
          if (item) void run(() => addEntryToTraining(trainingId, item.entry.id))
        }}
        onCreate={(name) => {
          if (!item) return
          void run(async () => {
            const training = await createTraining(item.dictionary.id, name)
            await addEntryToTraining(training.id, item.entry.id)
          })
        }}
      />
      <ConfirmDialog
        open={!!deleteId}
        title={t('dict.delete')}
        body={t('dict.deleteConfirm')}
        confirmLabel={t('common.delete')}
        danger
        onCancel={() => setDeleteId(null)}
        onConfirm={() => {
          if (!deleteId) return
          void deleteEntry(deleteId).catch((err) => console.error('Delete failed', err))
          setDeleteId(null)
        }}
      />
    </>
  )
}
