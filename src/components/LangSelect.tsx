import { LANGS, type Lang } from '../types/models'
import { LANG_FLAGS, LANG_LABELS } from '../utils/languages'

type Props = {
  value: Lang
  onChange: (lang: Lang) => void
  exclude?: Lang
  only?: Lang[]
  id?: string
}

export function LangSelect({ value, onChange, exclude, only, id }: Props) {
  const codes = (only ?? LANGS).filter((code) => code !== exclude)
  return (
    <select
      id={id}
      className="lang-select"
      value={value}
      onChange={(e) => onChange(e.target.value as Lang)}
    >
      {codes.map((code) => (
        <option key={code} value={code}>
          {LANG_FLAGS[code]} {LANG_LABELS[code]}
        </option>
      ))}
    </select>
  )
}
