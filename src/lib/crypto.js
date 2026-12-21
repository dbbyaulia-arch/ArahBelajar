export function isValidEmail(rawEmail) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((rawEmail || '').trim())
}

export function normalizeEmail(rawEmail) {
  const email = (rawEmail || '').trim().toLowerCase()
  const [local, domain] = email.split('@')
  if (!local || !domain) return email

  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    const cleanLocal = local.split('+')[0].replace(/\./g, '')
    return `${cleanLocal}@gmail.com`
  }
  return `${local}@${domain}`
}

export function maskEmail(rawEmail) {
  const email = (rawEmail || '').trim().toLowerCase()
  const [local, domain] = email.split('@')
  if (!local || !domain) return '***'
  const visible = local.slice(0, Math.min(2, local.length))
  return `${visible}***@${domain}`
}

export async function hashEmail(rawEmail) {
  const normalized = normalizeEmail(rawEmail)
  const data = new TextEncoder().encode(normalized)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}
