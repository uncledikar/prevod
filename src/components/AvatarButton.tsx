import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '../store/authStore'
import { profileFromUser, readCachedProfile, rememberUserProfile } from '../utils/profileCache'

function displayName(email: string | undefined, fullName: string | undefined): string {
  if (fullName?.trim()) return fullName.trim()
  if (email) return email
  return '—'
}

function initials(label: string): string {
  const parts = label.split(/[\s@._-]+/).filter(Boolean)
  const a = parts[0]?.[0] ?? '?'
  const b = parts[1]?.[0] ?? ''
  return (a + b).toUpperCase()
}

export function AvatarButton() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const [avatarBroken, setAvatarBroken] = useState(false)

  useEffect(() => {
    if (user) rememberUserProfile(user)
  }, [user])

  useEffect(() => {
    setAvatarBroken(false)
  }, [user?.id])

  const cached = user ? readCachedProfile(user.id) : readCachedProfile()
  const live = user ? profileFromUser(user) : null
  const name = displayName(live?.email || cached?.email, live?.name || cached?.name)
  const avatarUrl = live?.avatarUrl || cached?.avatarUrl || ''

  return (
    <button
      type="button"
      className="icon-btn auth-btn auth-avatar-btn"
      onClick={() => navigate('/')}
      title={t('nav.translate')}
      aria-label={t('nav.translate')}
    >
      {avatarUrl && !avatarBroken ? (
        <img
          className="auth-avatar"
          src={avatarUrl}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setAvatarBroken(true)}
        />
      ) : (
        <span className="auth-initials">{initials(name)}</span>
      )}
    </button>
  )
}
