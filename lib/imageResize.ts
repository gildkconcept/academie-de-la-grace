// Réduit une photo dans le navigateur avant l'envoi : les photos de téléphone font
// souvent 3 à 10 Mo (refusées au-delà de 5 Mo) et certains formats (HEIC sur iPhone)
// ne sont pas acceptés tels quels. On redessine l'image en JPEG de 800 px au plus,
// soit environ 100 à 200 ko : l'envoi est rapide, même sur une connexion mobile faible.
export async function resizeImageForUpload(file: File, maxSize = 800, quality = 0.85): Promise<File> {
  if (typeof window === 'undefined' || !file.type.startsWith('image/')) return file

  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Image illisible'))
      el.src = url
    })
    const scale = Math.min(1, maxSize / Math.max(img.naturalWidth, img.naturalHeight))
    const width = Math.max(1, Math.round(img.naturalWidth * scale))
    const height = Math.max(1, Math.round(img.naturalHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.fillStyle = '#ffffff' // fond blanc pour les PNG transparents
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(img, 0, 0, width, height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (!blob) return file
    return new File([blob], 'profile.jpg', { type: 'image/jpeg' })
  } finally {
    URL.revokeObjectURL(url)
  }
}
