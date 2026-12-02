// lib/authToken.ts
// La session est désormais dans un cookie httpOnly posé par le serveur : le jeton
// n'est plus lisible par le JavaScript de la page (protection contre le vol de session).
// Ce fichier ne sert qu'à la transition : un ancien jeton encore présent dans le
// navigateur est envoyé une dernière fois pour obtenir le cookie, puis effacé.
const LEGACY_KEY = 'token'

export function getLegacyToken(): string {
  if (typeof window === 'undefined') return ''
  try {
    return window.localStorage.getItem(LEGACY_KEY) || ''
  } catch {
    return ''
  }
}

export function clearLegacyToken() {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(LEGACY_KEY)
  } catch {
    // stockage indisponible (navigation privée) : rien à effacer
  }
}

// En-têtes à ajouter aux appels fetch() faits sans axios
export function authHeaders(): Record<string, string> {
  const legacy = getLegacyToken()
  return { 'X-Auth-Mode': 'cookie', ...(legacy ? { Authorization: `Bearer ${legacy}` } : {}) }
}
