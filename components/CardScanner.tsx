// components/CardScanner.tsx
// Scanner de QR code avec la caméra du téléphone (navigateur, HTTPS requis).
// - caméra ARRIÈRE imposée : on la demande explicitement, puis on vérifie ; si le
//   téléphone a quand même ouvert la caméra frontale, on bascule sur la caméra arrière ;
// - bouton « Changer de caméra » (choix mémorisé sur le téléphone) et lampe torche si possible ;
// - mise au point automatique continue quand le téléphone le permet ;
// - lecture : détecteur natif (BarcodeDetector) + jsQR sur le cadre central en pleine
//   résolution, puis sur l'image entière (les petits QR de carte passent beaucoup mieux).
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { cameraErrorMessage, decodeFrame, preloadQrDecoder } from '@/lib/qrDecode'

interface CardScannerProps {
  active: boolean
  paused?: boolean
  onDetected: (raw: string) => void
}

type NativeDetector = { detect: (source: CanvasImageSource) => Promise<Array<{ rawValue: string }>> }

const MIN_DELAY_MS = 120
const CROP_MAX = 800 // taille max (px) du cadre central analysé
const FULL_MAX = 960 // largeur max de l'image entière analysée
const CAMERA_KEY = 'cardScannerCameraId'

const FRONT_LABEL = /front|user|avant|frontale|selfie|facetime/i
const BACK_LABEL = /back|rear|environment|arri[eè]re|world/i
// Objectifs secondaires à éviter par défaut (mise au point de près souvent impossible)
const SECONDARY_LABEL = /ultra|wide|grand[- ]angle|tele|t[ée]l[ée]objectif|depth|macro|infrared|\bir\b|dual|triple/i

function isFrontCamera(track: MediaStreamTrack | undefined): boolean {
  if (!track) return false
  const settings = (track.getSettings?.() || {}) as MediaTrackSettings
  if (settings.facingMode === 'user') return true
  if (settings.facingMode === 'environment') return false
  return FRONT_LABEL.test(track.label || '')
}

// Choisit la meilleure caméra arrière (les noms ne sont visibles qu'après l'autorisation)
function pickBackCamera(devices: MediaDeviceInfo[]): MediaDeviceInfo | null {
  const back = devices.filter((d) => BACK_LABEL.test(d.label) && !FRONT_LABEL.test(d.label))
  if (back.length === 0) return null
  const main = back.filter((d) => !SECONDARY_LABEL.test(d.label))
  const list = main.length ? main : back
  // Android : « camera2 0, facing back » est en général l'objectif principal
  const num = (d: MediaDeviceInfo) => Number((d.label.match(/(\d+)/) || [])[1] ?? 99)
  return [...list].sort((a, b) => num(a) - num(b))[0]
}

async function listCameras(): Promise<MediaDeviceInfo[]> {
  try {
    const all = await navigator.mediaDevices.enumerateDevices()
    return all.filter((d) => d.kind === 'videoinput')
  } catch {
    return []
  }
}

function readSavedCamera(): string {
  try {
    return localStorage.getItem(CAMERA_KEY) || ''
  } catch {
    return ''
  }
}

function saveCamera(id: string) {
  try {
    if (id) localStorage.setItem(CAMERA_KEY, id)
    else localStorage.removeItem(CAMERA_KEY)
  } catch {
    /* stockage indisponible : sans importance */
  }
}

const SIZE = { width: { ideal: 1920 }, height: { ideal: 1080 } }

function getStream(video: MediaTrackConstraints): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({ video, audio: false })
}

const isConstraintError = (error: any) =>
  error?.name === 'OverconstrainedError' || error?.name === 'ConstraintNotSatisfiedError' || error?.name === 'NotFoundError'

// Ouvre la caméra choisie par l'utilisateur, sinon la caméra arrière
async function openCamera(deviceId: string): Promise<MediaStream> {
  if (deviceId) {
    try {
      return await getStream({ deviceId: { exact: deviceId }, ...SIZE })
    } catch (error) {
      if (!isConstraintError(error)) throw error
      saveCamera('') // caméra mémorisée disparue : retour au choix automatique
    }
  }
  try {
    return await getStream({ facingMode: { exact: 'environment' }, ...SIZE })
  } catch (error) {
    if (!isConstraintError(error)) throw error
  }
  try {
    return await getStream({ facingMode: { ideal: 'environment' }, ...SIZE })
  } catch (error) {
    if (!isConstraintError(error)) throw error
  }
  return getStream({})
}

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop())
}

export function CardScanner({ active, paused = false, onDetected }: CardScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<number | null>(null)
  const runningRef = useRef(false)
  const pausedRef = useRef(paused)
  const onDetectedRef = useRef(onDetected)
  const [status, setStatus] = useState<'idle' | 'starting' | 'scanning' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([])
  const [currentCamera, setCurrentCamera] = useState('')
  const [requestedCamera, setRequestedCamera] = useState<string | null>(null)
  const [mirrored, setMirrored] = useState(false)
  const [torchAvailable, setTorchAvailable] = useState(false)
  const [torchOn, setTorchOn] = useState(false)

  useEffect(() => {
    pausedRef.current = paused
  }, [paused])
  useEffect(() => {
    onDetectedRef.current = onDetected
  }, [onDetected])

  const stop = useCallback(() => {
    runningRef.current = false
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    stopStream(streamRef.current)
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setTorchOn(false)
    setTorchAvailable(false)
  }, [])

  useEffect(() => {
    if (!active) {
      stop()
      setStatus('idle')
      return
    }

    let cancelled = false
    runningRef.current = true
    setErrorMessage(null)
    setStatus('starting')

    const start = async () => {
      try {
        if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
          throw Object.assign(new Error('unsupported'), { name: window.isSecureContext ? 'NotFoundError' : 'SecurityError' })
        }

        const wanted = requestedCamera ?? readSavedCamera()
        let stream = await openCamera(wanted)
        if (cancelled) return stopStream(stream)

        let list = await listCameras()

        // Le téléphone a ouvert la caméra frontale sans qu'on l'ait choisie : on passe à l'arrière
        if (!wanted && isFrontCamera(stream.getVideoTracks()[0])) {
          const frontId = stream.getVideoTracks()[0]?.getSettings?.().deviceId
          const back =
            pickBackCamera(list) || list.find((d) => d.deviceId && d.deviceId !== frontId && !FRONT_LABEL.test(d.label))
          if (back?.deviceId) {
            stopStream(stream) // certains téléphones refusent d'ouvrir deux caméras à la fois
            try {
              stream = await getStream({ deviceId: { exact: back.deviceId }, ...SIZE })
            } catch {
              stream = await openCamera('')
            }
            if (cancelled) return stopStream(stream)
            list = await listCameras()
          }
        }

        streamRef.current = stream
        const track = stream.getVideoTracks()[0]
        setCameras(list)
        setCurrentCamera(track?.getSettings?.().deviceId || '')
        setMirrored(isFrontCamera(track))

        // Mise au point automatique continue + lampe torche si le téléphone le permet
        try {
          const caps = (track?.getCapabilities?.() || {}) as any
          if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
            await track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as any] })
          }
          setTorchAvailable(Boolean(caps.torch))
        } catch {
          /* réglage non pris en charge : sans importance */
        }

        const video = videoRef.current
        if (!video) return
        video.srcObject = stream
        video.setAttribute('playsinline', 'true')
        video.muted = true
        await video.play()
        if (cancelled) return

        // Détecteur natif si disponible (rapide, optimisé par le téléphone)
        let detector: NativeDetector | null = null
        const Native = (window as any).BarcodeDetector
        if (Native) {
          try {
            const formats: string[] | undefined = await Native.getSupportedFormats?.()
            if (!formats || formats.includes('qr_code')) detector = new Native({ formats: ['qr_code'] })
          } catch {
            detector = null
          }
        }
        await preloadQrDecoder() // jsQR sert toujours de secours
        if (cancelled) return

        setStatus('scanning')

        let frame = 0
        const canvas = canvasRef.current || (canvasRef.current = document.createElement('canvas'))
        const ctx = canvas.getContext('2d', { willReadFrequently: true })

        const readWithJsQR = async (full: boolean): Promise<string | null> => {
          if (!ctx) return null
          const vw = video.videoWidth
          const vh = video.videoHeight
          let sx = 0
          let sy = 0
          let sw = vw
          let sh = vh
          if (!full) {
            // Cadre central (zone du carré doré), analysé en pleine résolution
            const side = Math.round(Math.min(vw, vh) * 0.8)
            sx = Math.round((vw - side) / 2)
            sy = Math.round((vh - side) / 2)
            sw = side
            sh = side
          }
          const scale = Math.min(1, (full ? FULL_MAX : CROP_MAX) / sw)
          const width = Math.max(1, Math.round(sw * scale))
          const height = Math.max(1, Math.round(sh * scale))
          canvas.width = width
          canvas.height = height
          ctx.drawImage(video, sx, sy, sw, sh, 0, 0, width, height)
          const image = ctx.getImageData(0, 0, width, height)
          return decodeFrame({ data: image.data, width, height })
        }

        const tick = async () => {
          if (!runningRef.current) return
          const started = Date.now()
          try {
            if (!pausedRef.current && video.readyState >= 2 && video.videoWidth > 0) {
              frame += 1
              let raw: string | null = null

              if (detector) {
                try {
                  const found = await detector.detect(video)
                  raw = found?.[0]?.rawValue || null
                } catch {
                  detector = null // le détecteur natif a échoué : jsQR prend le relais
                }
              }

              // jsQR à chaque image sans détecteur natif, une image sur deux sinon
              // (sur certains téléphones, le détecteur natif ne trouve jamais rien)
              if (!raw && (!detector || frame % 2 === 0)) {
                raw = await readWithJsQR(false)
                if (!raw && frame % 3 === 0) raw = await readWithJsQR(true)
              }

              if (raw && runningRef.current) onDetectedRef.current(raw)
            }
          } catch (error) {
            console.error('Erreur de lecture du QR code:', error)
          }
          if (runningRef.current) {
            const wait = Math.max(0, MIN_DELAY_MS - (Date.now() - started))
            timerRef.current = window.setTimeout(tick, wait)
          }
        }
        tick()
      } catch (error) {
        if (cancelled) return
        stop()
        setErrorMessage(cameraErrorMessage(error))
        setStatus('error')
      }
    }

    start()

    return () => {
      cancelled = true
      stop()
    }
  }, [active, attempt, requestedCamera, stop])

  const switchCamera = () => {
    if (cameras.length < 2) return
    const index = cameras.findIndex((c) => c.deviceId === currentCamera)
    const next = cameras[(index + 1) % cameras.length]
    if (!next?.deviceId) return
    saveCamera(next.deviceId)
    setRequestedCamera(next.deviceId)
  }

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0]
    if (!track) return
    try {
      await track.applyConstraints({ advanced: [{ torch: !torchOn } as any] })
      setTorchOn(!torchOn)
    } catch {
      setTorchAvailable(false)
    }
  }

  const currentLabel = cameras.find((c) => c.deviceId === currentCamera)?.label || ''

  return (
    <div>
      <div className="relative w-full overflow-hidden rounded-xl bg-black" style={{ aspectRatio: '4 / 3' }}>
        <video
          ref={videoRef}
          className="absolute inset-0 w-full h-full object-cover"
          style={mirrored ? { transform: 'scaleX(-1)' } : undefined}
          playsInline
          muted
        />

        {status === 'scanning' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div
              className="rounded-2xl"
              style={{ width: '62%', aspectRatio: '1 / 1', border: '3px solid rgba(224,184,74,0.9)', boxShadow: '0 0 0 9999px rgba(0,0,0,0.35)' }}
            />
          </div>
        )}

        {status === 'scanning' && mirrored && cameras.length > 1 && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 w-max max-w-[90%] px-3 py-1 rounded-full bg-red-600/85 text-white text-xs text-center">
            Caméra avant : appuyez sur « Changer de caméra »
          </div>
        )}

        {status === 'idle' && (
          <div className="absolute inset-0 flex items-center justify-center text-white/60 text-sm px-6 text-center">
            La caméra est arrêtée. Appuyez sur « Démarrer le scanner ».
          </div>
        )}

        {status === 'starting' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-white/80 text-sm px-6 text-center gap-3">
            <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin" />
            Démarrage de la caméra… autorisez {"l'accès"} si le navigateur le demande.
          </div>
        )}

        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 gap-3 bg-black/80">
            <p className="text-red-200 text-sm">{errorMessage}</p>
            <button
              type="button"
              onClick={() => setAttempt((n) => n + 1)}
              className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-white/15 hover:bg-white/25 transition-colors"
            >
              Réessayer
            </button>
          </div>
        )}

        {status === 'scanning' && paused && (
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/70 text-white text-xs">
            Traitement…
          </div>
        )}
      </div>

      {status === 'scanning' && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {cameras.length > 1 && (
            <button
              type="button"
              onClick={switchCamera}
              className="px-3 py-2 rounded-lg text-xs font-medium text-white bg-white/15 hover:bg-white/25 transition-colors"
            >
              🔄 Changer de caméra
            </button>
          )}
          {torchAvailable && (
            <button
              type="button"
              onClick={toggleTorch}
              className="px-3 py-2 rounded-lg text-xs font-medium text-white bg-white/15 hover:bg-white/25 transition-colors"
            >
              {torchOn ? '🔦 Éteindre la lampe' : '🔦 Allumer la lampe'}
            </button>
          )}
          <span className="text-white/50 text-[11px] leading-tight">
            Placez le QR de la carte dans le carré, à 10–20 cm du téléphone.
            {currentLabel ? ` Caméra : ${currentLabel}` : ''}
          </span>
        </div>
      )}
    </div>
  )
}
