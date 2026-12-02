// lib/geolocation.ts
// Position du téléphone, obligatoire pour pointer avec le code de présence.

export type Position = { lat: number; lng: number; accuracy: number }

export class LocationError extends Error {}

export function getCurrentPosition(timeoutMs = 15000): Promise<Position> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new LocationError("Votre navigateur ne permet pas la localisation. Utilisez Chrome ou Safari à jour."))
      return
    }
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      reject(new LocationError('La localisation nécessite une connexion sécurisée (https).'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy || 0) }),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(new LocationError("Localisation refusée. Autorisez l'accès à la position pour ce site dans les réglages du navigateur, puis réessayez."))
        } else if (err.code === err.TIMEOUT) {
          reject(new LocationError('Position introuvable à temps. Activez le GPS (localisation) du téléphone et réessayez, si possible près d’une fenêtre.'))
        } else {
          reject(new LocationError('Position indisponible. Activez la localisation du téléphone et réessayez.'))
        }
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30000 }
    )
  })
}
