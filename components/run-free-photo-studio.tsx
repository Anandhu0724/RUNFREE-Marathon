'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Camera, Check, ChevronLeft, ChevronRight, Download, FlipHorizontal, ImagePlus, Redo2, RotateCcw, RotateCw, Share2, Undo2, Upload, X } from 'lucide-react'
import { CONFIG } from '@/lib/run-free-config'

const FRAME_URL = CONFIG.FRAME_URL
const SITE_URL = CONFIG.SITE_URL
const CAPTION = "I'm running free on 12 January 2027 at RUN FREE – Against Substance Abuse, Kuttikkanam. Say NO to drugs, say YES to life. Join me: https://runfree.vercel.app #RunFree #SayNoToDrugs #NSS #MBCCET"
const presets = ['Original', 'Vivid', 'Warm', 'Cool', 'Mono', 'Sepia', 'Fade', 'Dramatic', 'Soft Glow', 'Run Free'] as const
const presetFilters: Record<(typeof presets)[number], string> = {
  Original: 'none', Vivid: 'saturate(1.35) contrast(1.08)', Warm: 'sepia(.18) saturate(1.15)', Cool: 'hue-rotate(10deg) saturate(1.12)',
  Mono: 'grayscale(1)', Sepia: 'sepia(.8)', Fade: 'contrast(.86) brightness(1.08) saturate(.82)', Dramatic: 'contrast(1.28) saturate(1.14)',
  'Soft Glow': 'brightness(1.08) saturate(1.08)', 'Run Free': 'saturate(1.18) contrast(1.05) hue-rotate(-5deg)',
}
const aspectRatios: Record<string, number | null> = { 'Frame fit': 4 / 5, 'Square': 1, 'Story': 9 / 16, 'Wide': 16 / 9, 'Circle': 1, 'Free': null }
const steps = ['Photo', 'Crop', 'Filters', 'Frame', 'Share']
type StudioProps = { onClose: () => void; initialName?: string }
type StickerKind = 'runner' | 'medal' | 'drop' | 'burst' | 'streak'
type StickerItem = { id: string; kind: StickerKind; x: number; y: number; scale: number; rotation: number }
type FrameStyle = 'official' | 'classic'
type EditorSnapshot = {
  zoom: number; pan: { x: number; y: number }; rotation: number; straighten: number; flipped: boolean; aspect: string
  filterName: (typeof presets)[number]; intensity: number; brightness: number; contrast: number; saturation: number
  warmth: number; vignette: number; blend: number; gradientStyle: 'Subtle' | 'Balanced' | 'Cinematic'
  darkness: 'Off' | 'Light' | 'Medium'; frameStyle: FrameStyle; nameChip: boolean; name: string; stickers: StickerItem[]
}

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop())
}

function smoothstep(edge: number, value: number) {
  const amount = Math.max(0, Math.min(1, value / edge))
  return amount * amount * (3 - 2 * amount)
}

function applyPixelFilter(canvas: HTMLCanvasElement, options: { filterName: (typeof presets)[number]; intensity: number; brightness: number; contrast: number; saturation: number; warmth: number }) {
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return
  try {
    const image = context.getImageData(0, 0, canvas.width, canvas.height)
    const pixels = image.data
    const presetContrast = options.filterName === 'Dramatic' ? 1.28 : options.filterName === 'Vivid' || options.filterName === 'Run Free' ? 1.08 : options.filterName === 'Fade' ? .86 : 1
    const presetSaturation = options.filterName === 'Vivid' ? 1.35 : options.filterName === 'Warm' ? 1.15 : options.filterName === 'Cool' ? 1.12 : options.filterName === 'Dramatic' ? 1.14 : options.filterName === 'Fade' ? .82 : options.filterName === 'Soft Glow' ? 1.08 : options.filterName === 'Run Free' ? 1.18 : 1
    const presetWarmth = options.filterName === 'Warm' ? 18 : options.filterName === 'Cool' ? -18 : options.filterName === 'Sepia' ? 34 : 0
    const amount = Math.max(0, Math.min(1, options.intensity / 100))
    for (let index = 0; index < pixels.length; index += 4) {
      const originalRed = pixels[index]
      const originalGreen = pixels[index + 1]
      const originalBlue = pixels[index + 2]
      let red = originalRed
      let green = originalGreen
      let blue = originalBlue
      if (options.filterName === 'Mono') {
        const gray = red * .299 + green * .587 + blue * .114
        red = gray; green = gray; blue = gray
      } else if (options.filterName === 'Sepia') {
        const sourceRed = red; const sourceGreen = green; const sourceBlue = blue
        red = sourceRed * .393 + sourceGreen * .769 + sourceBlue * .189
        green = sourceRed * .349 + sourceGreen * .686 + sourceBlue * .168
        blue = sourceRed * .272 + sourceGreen * .534 + sourceBlue * .131
      }
      const luminance = red * .299 + green * .587 + blue * .114
      const saturation = options.saturation / 100 * presetSaturation
      red = luminance + (red - luminance) * saturation
      green = luminance + (green - luminance) * saturation
      blue = luminance + (blue - luminance) * saturation
      const warmth = options.warmth + presetWarmth
      red += warmth * .45
      blue -= warmth * .45
      if (options.filterName === 'Run Free') {
        if (luminance < 90) blue += 12
        if (luminance > 175) green += 8
      }
      const contrast = options.contrast / 100 * presetContrast
      red = (red - 128) * contrast + 128
      green = (green - 128) * contrast + 128
      blue = (blue - 128) * contrast + 128
      const brightness = options.brightness / 100 * (options.filterName === 'Fade' || options.filterName === 'Soft Glow' ? 1.08 : 1)
      red *= brightness; green *= brightness; blue *= brightness
      pixels[index] = Math.max(0, Math.min(255, originalRed + (red - originalRed) * amount))
      pixels[index + 1] = Math.max(0, Math.min(255, originalGreen + (green - originalGreen) * amount))
      pixels[index + 2] = Math.max(0, Math.min(255, originalBlue + (blue - originalBlue) * amount))
    }
    context.putImageData(image, 0, 0)
  } catch {
    // Keep the unfiltered preview if this browser cannot read canvas pixels.
  }
}

export default function RunFreePhotoStudio({ onClose, initialName = '' }: StudioProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const previewRef = useRef<HTMLCanvasElement>(null)
  const sourceRef = useRef<HTMLCanvasElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const dragRef = useRef<{ x: number; y: number } | null>(null)
  const pointerPointsRef = useRef(new Map<number, { x: number; y: number }>())
  const pinchRef = useRef<{ distance: number; zoom: number; angle: number; stickerScale: number; stickerRotation: number; stickerId: string | null } | null>(null)
  const resizeRef = useRef<{ pointerId: number; x: number; y: number; zoom: number; direction: string } | null>(null)
  const dragStickerRef = useRef<string | null>(null)
  const dragPhotoRef = useRef(false)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const undoStackRef = useRef<EditorSnapshot[]>([])
  const redoStackRef = useRef<EditorSnapshot[]>([])
  const lastSnapshotRef = useRef('')
  const restoringSnapshotRef = useRef(false)
  const undoActionRef = useRef<() => void>(() => undefined)
  const redoActionRef = useRef<() => void>(() => undefined)
  const [step, setStep] = useState(0)
  const [sourceReady, setSourceReady] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [cameraOn, setCameraOn] = useState(false)
  const [thumbnailUrl, setThumbnailUrl] = useState('')
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user')
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const [showFaceGuide, setShowFaceGuide] = useState(false)
  const [rotation, setRotation] = useState(0)
  const [straighten, setStraighten] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [aspect, setAspect] = useState('Frame fit')
  const [filterName, setFilterName] = useState<(typeof presets)[number]>('Original')
  const [intensity, setIntensity] = useState(100)
  const [brightness, setBrightness] = useState(100)
  const [contrast, setContrast] = useState(100)
  const [saturation, setSaturation] = useState(100)
  const [warmth, setWarmth] = useState(0)
  const [vignette, setVignette] = useState(0)
  const [compare, setCompare] = useState(false)
  const [frame, setFrame] = useState<HTMLCanvasElement | HTMLImageElement | null>(null)
  const [frameError, setFrameError] = useState('')
  const [frameStyle, setFrameStyle] = useState<FrameStyle>('official')
  const [blend, setBlend] = useState(60)
  const [gradientStyle, setGradientStyle] = useState<'Subtle' | 'Balanced' | 'Cinematic'>('Balanced')
  const [darkness, setDarkness] = useState<'Off' | 'Light' | 'Medium'>('Off')
  const [nameChip, setNameChip] = useState(false)
  const [name, setName] = useState(initialName.slice(0, 30))
  const [stickers, setStickers] = useState<StickerItem[]>([])
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null)
  const [historyVersion, setHistoryVersion] = useState(0)
  const [caption, setCaption] = useState(CAPTION)
  const [status, setStatus] = useState('')

  function closeStudio() {
    stopStream(streamRef.current)
    streamRef.current = null
    sourceRef.current = null
    onClose()
  }

  useEffect(() => {
    returnFocusRef.current = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const frameImage = new Image()
    frameImage.onload = () => {
      setFrameError('')
      const testCanvas = document.createElement('canvas')
      testCanvas.width = frameImage.naturalWidth
      testCanvas.height = frameImage.naturalHeight
      const context = testCanvas.getContext('2d', { willReadFrequently: true })
      if (!context) return setFrameError('The official frame could not be opened in this browser.')
      context.drawImage(frameImage, 0, 0)
      try {
        const pixels = context.getImageData(0, 0, testCanvas.width, testCanvas.height)
        const center = (Math.floor(testCanvas.height / 2) * testCanvas.width + Math.floor(testCanvas.width / 2)) * 4
        if (pixels.data[center + 3] > 245) {
          console.warn('RUN FREE frame has no transparent center; applying the documented black key fallback.')
          for (let index = 0; index < pixels.data.length; index += 4) {
            const maximum = Math.max(pixels.data[index], pixels.data[index + 1], pixels.data[index + 2])
            const alpha = smoothstep(60, maximum)
            if (maximum < 60 && maximum > 0) {
              const scale = 255 / maximum
              pixels.data[index] = Math.min(255, pixels.data[index] * scale)
              pixels.data[index + 1] = Math.min(255, pixels.data[index + 1] * scale)
              pixels.data[index + 2] = Math.min(255, pixels.data[index + 2] * scale)
            }
            pixels.data[index + 3] = Math.round(pixels.data[index + 3] * alpha)
          }
          context.putImageData(pixels, 0, 0)
          setFrame(testCanvas)
        } else setFrame(frameImage)
      } catch {
        setFrameError('The official frame could not be prepared. Please check the frame PNG and reload.')
      }
    }
    frameImage.onerror = () => setFrameError(`The official frame is not installed at ${FRAME_URL}.`)
    frameImage.src = FRAME_URL
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); closeStudio(); return }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) redoActionRef.current()
        else undoActionRef.current()
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault()
        redoActionRef.current()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [href], video[tabindex="0"]'))
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', onKeyDown)
    window.setTimeout(() => dialogRef.current?.querySelector<HTMLElement>('button')?.focus(), 0)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
      stopStream(streamRef.current)
      sourceRef.current = null
      returnFocusRef.current?.focus()
    }
  }, [])

  useEffect(() => {
    if (!sourceReady || step !== 1) { setShowFaceGuide(false); return }
    setShowFaceGuide(true)
    const timer = window.setTimeout(() => setShowFaceGuide(false), 3000)
    return () => window.clearTimeout(timer)
  }, [sourceReady, step])

  function getEditorSnapshot(): EditorSnapshot {
    return { zoom, pan, rotation, straighten, flipped, aspect, filterName, intensity, brightness, contrast, saturation, warmth, vignette, blend, gradientStyle, darkness, frameStyle, nameChip, name, stickers }
  }

  useEffect(() => {
    const snapshot = getEditorSnapshot()
    const serialized = JSON.stringify(snapshot)
    if (restoringSnapshotRef.current) {
      restoringSnapshotRef.current = false
      lastSnapshotRef.current = serialized
      return
    }
    if (!lastSnapshotRef.current) {
      lastSnapshotRef.current = serialized
      return
    }
    if (serialized === lastSnapshotRef.current) return
    undoStackRef.current.push(JSON.parse(lastSnapshotRef.current) as EditorSnapshot)
    undoStackRef.current = undoStackRef.current.slice(-20)
    redoStackRef.current = []
    lastSnapshotRef.current = serialized
    setHistoryVersion((version) => version + 1)
  }, [zoom, pan, rotation, straighten, flipped, aspect, filterName, intensity, brightness, contrast, saturation, warmth, vignette, blend, gradientStyle, darkness, frameStyle, nameChip, name, stickers])

  useEffect(() => {
    if (selectedStickerId && !stickers.some((sticker) => sticker.id === selectedStickerId)) setSelectedStickerId(null)
  }, [selectedStickerId, stickers])

  function applyEditorSnapshot(snapshot: EditorSnapshot) {
    restoringSnapshotRef.current = true
    lastSnapshotRef.current = JSON.stringify(snapshot)
    setZoom(snapshot.zoom); setPan(snapshot.pan); setRotation(snapshot.rotation); setStraighten(snapshot.straighten)
    setFlipped(snapshot.flipped); setAspect(snapshot.aspect); setFilterName(snapshot.filterName); setIntensity(snapshot.intensity)
    setBrightness(snapshot.brightness); setContrast(snapshot.contrast); setSaturation(snapshot.saturation); setWarmth(snapshot.warmth)
    setVignette(snapshot.vignette); setBlend(snapshot.blend); setGradientStyle(snapshot.gradientStyle); setDarkness(snapshot.darkness)
    setFrameStyle(snapshot.frameStyle); setNameChip(snapshot.nameChip); setName(snapshot.name); setStickers(snapshot.stickers)
    setHistoryVersion((version) => version + 1)
  }

  function undoEdit() {
    const previous = undoStackRef.current.pop()
    if (!previous) return
    redoStackRef.current.push(getEditorSnapshot())
    applyEditorSnapshot(previous)
  }

  function redoEdit() {
    const next = redoStackRef.current.pop()
    if (!next) return
    undoStackRef.current.push(getEditorSnapshot())
    applyEditorSnapshot(next)
  }

  undoActionRef.current = undoEdit
  redoActionRef.current = redoEdit

  function drawClassicFrame(target: CanvasRenderingContext2D, width: number, height: number) {
    const overlay = document.createElement('canvas')
    overlay.width = 1080
    overlay.height = 1350
    const context = overlay.getContext('2d')
    if (!context) return
    const gradient = context.createLinearGradient(0, 0, 1080, 1350)
    gradient.addColorStop(0, 'rgba(25,120,247,.96)')
    gradient.addColorStop(1, 'rgba(14,18,80,.98)')
    context.fillStyle = gradient
    context.fillRect(0, 0, 1080, 1350)
    context.clearRect(72, 245, 936, 770)
    context.strokeStyle = 'rgba(230,240,255,.62)'
    context.lineWidth = 7
    for (let lane = 0; lane < 5; lane++) {
      context.beginPath()
      context.moveTo(20 + lane * 34, 175)
      context.bezierCurveTo(170 + lane * 24, 230, 160 + lane * 20, 1100, 20 + lane * 34, 1170)
      context.stroke()
      context.beginPath()
      context.moveTo(1060 - lane * 34, 175)
      context.bezierCurveTo(910 - lane * 24, 230, 920 - lane * 20, 1100, 1060 - lane * 34, 1170)
      context.stroke()
    }
    context.clearRect(72, 245, 936, 770)
    context.strokeStyle = '#9bf03c'
    context.lineWidth = 14
    context.strokeRect(72, 245, 936, 770)
    context.fillStyle = '#0e1250'
    context.fillRect(0, 1080, 1080, 270)
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillStyle = '#9bf03c'
    context.font = '58px Anton, sans-serif'
    context.fillText('RUN FREE', 540, 86)
    context.fillStyle = 'white'
    context.font = '700 32px Inter, sans-serif'
    context.fillText(`I'M ${name.trim() || 'RUNNING'} AND I'M RUNNING FREE`, 540, 1135, 980)
    context.font = '700 24px Inter, sans-serif'
    context.fillText('SAY NO TO DRUGS, SAY YES TO LIFE', 540, 1190, 980)
    context.fillStyle = '#c9d7f0'
    context.font = '600 19px Inter, sans-serif'
    context.fillText('12 JANUARY 2027 · KUTTIKKANAM', 540, 1242)
    context.fillStyle = '#9bf03c'
    context.font = '700 20px Inter, sans-serif'
    context.fillText('#RunFree', 540, 1292)
    target.drawImage(overlay, 0, 0, width, height)
  }

  function drawSticker(context: CanvasRenderingContext2D, sticker: StickerItem, width: number, height: number) {
    const size = sticker.scale * width
    context.save()
    context.translate(sticker.x * width, sticker.y * height)
    context.rotate(sticker.rotation * Math.PI / 180)
    context.scale(size / 100, size / 100)
    context.lineCap = 'round'
    context.lineJoin = 'round'
    if (sticker.kind === 'runner') {
      context.strokeStyle = '#9bf03c'; context.lineWidth = 10
      context.beginPath(); context.arc(0, -30, 11, 0, Math.PI * 2); context.fillStyle = 'white'; context.fill()
      context.beginPath(); context.moveTo(0, -18); context.lineTo(0, 12); context.lineTo(-18, 38); context.moveTo(0, 12); context.lineTo(22, 36); context.moveTo(0, -5); context.lineTo(-26, 7); context.moveTo(0, -5); context.lineTo(24, -23); context.stroke()
    } else if (sticker.kind === 'medal') {
      context.fillStyle = '#1978f7'; context.beginPath(); context.moveTo(-26, -42); context.lineTo(-5, -12); context.lineTo(-21, 4); context.lineTo(-42, -28); context.fill()
      context.fillStyle = '#9bf03c'; context.beginPath(); context.moveTo(26, -42); context.lineTo(5, -12); context.lineTo(21, 4); context.lineTo(42, -28); context.fill()
      context.fillStyle = '#f6c94b'; context.strokeStyle = 'white'; context.lineWidth = 4; context.beginPath(); context.arc(0, 18, 27, 0, Math.PI * 2); context.fill(); context.stroke()
      context.fillStyle = '#0e1250'; context.font = '700 24px Inter, sans-serif'; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillText('★', 0, 18)
    } else if (sticker.kind === 'drop') {
      context.beginPath(); context.moveTo(0, -48); context.bezierCurveTo(9, -27, 36, 1, 36, 20); context.arc(0, 20, 36, 0, Math.PI); context.bezierCurveTo(-36, 1, -9, -27, 0, -48); context.fillStyle = '#64c7ff'; context.fill(); context.strokeStyle = 'white'; context.lineWidth = 4; context.stroke()
    } else if (sticker.kind === 'burst') {
      context.beginPath()
      for (let point = 0; point < 20; point++) {
        const radius = point % 2 === 0 ? 48 : 25
        const angle = point * Math.PI / 10 - Math.PI / 2
        const x = Math.cos(angle) * radius; const y = Math.sin(angle) * radius
        if (point === 0) context.moveTo(x, y); else context.lineTo(x, y)
      }
      context.closePath(); context.fillStyle = '#9bf03c'; context.fill(); context.strokeStyle = 'white'; context.lineWidth = 3; context.stroke()
    } else {
      context.strokeStyle = '#9bf03c'; context.lineWidth = 18
      context.beginPath(); context.moveTo(-48, 25); context.quadraticCurveTo(-4, -26, 48, -22); context.stroke()
      context.strokeStyle = '#1978ff'; context.lineWidth = 5
      context.beginPath(); context.moveTo(-45, 37); context.quadraticCurveTo(0, -7, 45, -9); context.stroke()
    }
    context.restore()
  }

  function addSticker(kind: StickerKind) {
    if (stickers.length >= 6) return
    const sticker = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, kind, x: .5, y: .76, scale: .11, rotation: 0 }
    setStickers((current) => [...current, sticker])
    setSelectedStickerId(sticker.id)
  }

  function makeThumbnail(source: HTMLCanvasElement) {
    const thumbnail = document.createElement('canvas')
    thumbnail.width = 80
    thumbnail.height = 80
    const context = thumbnail.getContext('2d')
    if (!context) return
    const scale = Math.max(80 / source.width, 80 / source.height)
    const width = source.width * scale
    const height = source.height * scale
    context.drawImage(source, (80 - width) / 2, (80 - height) / 2, width, height)
    setThumbnailUrl(thumbnail.toDataURL('image/jpeg', .72))
  }

  function drawPhoto(context: CanvasRenderingContext2D, width: number, height: number, applyFilter = true) {
    const original = sourceRef.current
    if (!original) return
    const cropRatio = aspectRatios[aspect] ?? width / height
    const originalRatio = original.width / original.height
    let cropWidth = original.width
    let cropHeight = original.height
    if (originalRatio > cropRatio) cropWidth = original.height * cropRatio
    else cropHeight = original.width / cropRatio
    cropWidth /= zoom
    cropHeight /= zoom
    const maxX = Math.max(0, original.width - cropWidth)
    const maxY = Math.max(0, original.height - cropHeight)
    const cropX = maxX / 2 + pan.x / 1.5 * maxX / 2
    const cropY = maxY / 2 + pan.y / 1.5 * maxY / 2
    const cropScale = Math.min(1, (width * 2) / Math.max(cropWidth, cropHeight))
    const source = document.createElement('canvas')
    source.width = Math.max(1, Math.round(cropWidth * cropScale))
    source.height = Math.max(1, Math.round(cropHeight * cropScale))
    const sourceContext = source.getContext('2d')
    if (!sourceContext) return
    sourceContext.drawImage(original, cropX, cropY, cropWidth, cropHeight, 0, 0, source.width, source.height)
    const totalRotation = rotation + straighten
    const radians = totalRotation * Math.PI / 180
    const rotatedWidth = Math.abs(source.width * Math.cos(radians)) + Math.abs(source.height * Math.sin(radians))
    const rotatedHeight = Math.abs(source.width * Math.sin(radians)) + Math.abs(source.height * Math.cos(radians))
    const scale = Math.max(width / rotatedWidth, height / rotatedHeight)
    const imageWidth = rotatedWidth * scale
    const imageHeight = rotatedHeight * scale
    const drawTransformedPhoto = (target: CanvasRenderingContext2D, filter: string) => {
      const supportsFilter = typeof target.filter === 'string'
      target.save()
      target.translate(width / 2, height / 2)
      target.rotate(radians)
      if (flipped) target.scale(-1, 1)
      if (supportsFilter) target.filter = filter
      target.drawImage(source, -source.width * scale / 2, -source.height * scale / 2, source.width * scale, source.height * scale)
      target.restore()
      return supportsFilter
    }
    const filter = applyFilter && !compare
      ? `${presetFilters[filterName] === 'none' ? '' : presetFilters[filterName]} brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%) sepia(${Math.max(0, warmth) / 400}) hue-rotate(${warmth * .12}deg)`
      : 'none'
    const needsPixelFilter = filter !== 'none' && typeof context.filter !== 'string'
    if (filter !== 'none' && (intensity < 100 || needsPixelFilter)) {
      drawTransformedPhoto(context, 'none')
      const filtered = document.createElement('canvas')
      filtered.width = width
      filtered.height = height
      const filteredContext = filtered.getContext('2d')
      if (filteredContext) {
        const supportsFilter = drawTransformedPhoto(filteredContext, filter)
        if (!supportsFilter) applyPixelFilter(filtered, { filterName, intensity, brightness, contrast, saturation, warmth })
        context.save()
        context.globalAlpha = needsPixelFilter ? 1 : intensity / 100
        context.drawImage(filtered, 0, 0)
        context.restore()
      }
    } else drawTransformedPhoto(context, filter)
    const darknessFactor = darkness === 'Medium' ? 0.2 : darkness === 'Light' ? 0.1 : 0
    const strength = blend / 100 * ({ Subtle: 0.6, Balanced: 1, Cinematic: 1.4 }[gradientStyle])
    const gradient = context.createLinearGradient(0, 0, 0, height)
    gradient.addColorStop(0, `rgba(0,0,0,${(0.35 + darknessFactor) * strength})`)
    gradient.addColorStop(.25, `rgba(0,0,0,${(0.25 + darknessFactor) * strength})`)
    gradient.addColorStop(.4, `rgba(0,0,0,${0.1 * strength})`)
    gradient.addColorStop(.65, `rgba(0,0,0,${0.1 * strength})`)
    gradient.addColorStop(.85, `rgba(0,0,0,${0.4 * strength})`)
    gradient.addColorStop(1, `rgba(0,0,0,${(0.6 + darknessFactor) * strength})`)
    context.fillStyle = gradient
    context.fillRect(0, 0, width, height)
    if (vignette !== 0 || blend > 0) {
      const radial = context.createRadialGradient(width / 2, height / 2, width * .12, width / 2, height / 2, width * .75)
      const styleStrength = ({ Subtle: 0.6, Balanced: 1, Cinematic: 1.4 }[gradientStyle])
      const baseVignette = .3 * blend / 100 * styleStrength
      const vignetteColor = vignette >= 0 ? '0,0,0' : '255,255,255'
      const vignetteStrength = Math.max(0, Math.min(.7, baseVignette + vignette / 200))
      radial.addColorStop(0, `rgba(${vignetteColor},0)`)
      radial.addColorStop(1, `rgba(${vignetteColor},${vignetteStrength})`)
      context.fillStyle = radial
      context.fillRect(0, 0, width, height)
    }
    if (frameStyle === 'official' && frame) context.drawImage(frame, 0, 0, width, height)
    else if (frameStyle === 'classic') drawClassicFrame(context, width, height)
    // Replace this slot with the approved MBC/NSS marks when supplied.
    stickers.forEach((sticker) => drawSticker(context, sticker, width, height))
    if (nameChip && name.trim()) {
      context.font = `700 ${Math.round(width * .019)}px Inter, sans-serif`
      const chipWidth = Math.min(width - 120, context.measureText(name.slice(0, 30)).width + 34)
      context.fillStyle = 'rgba(8,10,51,.6)'
      context.beginPath()
      context.roundRect(60 * width / 1080, 1040 * height / 1350, chipWidth, 48 * height / 1350, 22)
      context.fill()
      context.fillStyle = 'white'
      context.textBaseline = 'middle'
      context.fillText(name.slice(0, 30), 77 * width / 1080, 1064 * height / 1350, chipWidth - 28)
    }
  }

  useEffect(() => {
    const canvas = previewRef.current
    if (!canvas || !sourceReady) return
    let frameRequest = 0
    let cancelled = false
    void document.fonts.ready.then(() => {
      if (cancelled) return
      frameRequest = window.requestAnimationFrame(() => {
        const context = canvas.getContext('2d')
        if (!context) return
        canvas.width = 864
        canvas.height = 1080
        drawPhoto(context, canvas.width, canvas.height)
      })
    })
    return () => { cancelled = true; window.cancelAnimationFrame(frameRequest) }
  }, [sourceReady, step, zoom, pan, rotation, straighten, flipped, filterName, intensity, brightness, contrast, saturation, warmth, vignette, compare, frame, blend, gradientStyle, darkness, frameStyle, nameChip, name, stickers])

  function beginCrop(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    if (step === 1 && (event.target as HTMLElement).dataset.cropHandle) {
      resizeRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, zoom, direction: (event.target as HTMLElement).dataset.cropHandle ?? 'bottom' }
      setDragging(true)
      return
    }
    if (step === 3 && previewRef.current) {
      const bounds = previewRef.current.getBoundingClientRect()
      const x = (event.clientX - bounds.left) / bounds.width
      const y = (event.clientY - bounds.top) / bounds.height
      const hit = [...stickers].reverse().find((sticker) => Math.hypot((sticker.x - x) * bounds.width, (sticker.y - y) * bounds.height) < sticker.scale * bounds.width * .7)
      if (!hit) {
        setSelectedStickerId(null)
        dragPhotoRef.current = true
        dragRef.current = { x: event.clientX, y: event.clientY }
        setDragging(true)
      }
      if (!hit) {
        pointerPointsRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
        return
      }
      setSelectedStickerId(hit.id)
      dragStickerRef.current = hit.id
    } else if (step !== 1) return
    pointerPointsRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointerPointsRef.current.size === 1) {
      dragRef.current = { x: event.clientX, y: event.clientY }
      setDragging(true)
    } else if (pointerPointsRef.current.size === 2) {
      const points = Array.from(pointerPointsRef.current.values())
      const sticker = dragStickerRef.current ? stickers.find((item) => item.id === dragStickerRef.current) : undefined
      pinchRef.current = {
        distance: Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y), zoom,
        angle: Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x) * 180 / Math.PI,
        stickerScale: sticker?.scale ?? 0, stickerRotation: sticker?.rotation ?? 0, stickerId: sticker?.id ?? null,
      }
      dragRef.current = null
      setDragging(false)
    }
  }

  function moveCrop(event: React.PointerEvent<HTMLDivElement>) {
    if (resizeRef.current?.pointerId === event.pointerId && previewRef.current) {
      const bounds = previewRef.current.getBoundingClientRect()
      const direction = resizeRef.current.direction
      const deltas = [
        ...(direction.includes('top') ? [(event.clientY - resizeRef.current.y) / bounds.height * 3] : []),
        ...(direction.includes('bottom') ? [(resizeRef.current.y - event.clientY) / bounds.height * 3] : []),
        ...(direction.includes('left') ? [(event.clientX - resizeRef.current.x) / bounds.width * 3] : []),
        ...(direction.includes('right') ? [(resizeRef.current.x - event.clientX) / bounds.width * 3] : []),
      ]
      const delta = deltas.reduce((total, value) => total + value, 0) / Math.max(1, deltas.length)
      setZoom(Math.max(1, Math.min(4, resizeRef.current.zoom + delta)))
      return
    }
    const points = pointerPointsRef.current
    if (points.has(event.pointerId)) points.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (points.size >= 2 && pinchRef.current) {
      const activePoints = Array.from(points.values())
      const distance = Math.hypot(activePoints[0].x - activePoints[1].x, activePoints[0].y - activePoints[1].y)
      if (pinchRef.current.stickerId) {
        const angle = Math.atan2(activePoints[1].y - activePoints[0].y, activePoints[1].x - activePoints[0].x) * 180 / Math.PI
        setStickers((current) => current.map((sticker) => sticker.id === pinchRef.current?.stickerId ? { ...sticker, scale: Math.max(.05, Math.min(.25, pinchRef.current.stickerScale * distance / Math.max(1, pinchRef.current.distance))), rotation: pinchRef.current.stickerRotation + angle - pinchRef.current.angle } : sticker))
        return
      }
      setZoom(Math.max(1, Math.min(4, pinchRef.current.zoom * distance / Math.max(1, pinchRef.current.distance))))
      return
    }
    if (!dragRef.current || !previewRef.current) return
    const bounds = previewRef.current.getBoundingClientRect()
    if (step === 3 && dragStickerRef.current) {
      const x = Math.max(.04, Math.min(.96, (event.clientX - bounds.left) / bounds.width))
      const y = Math.max(.04, Math.min(.96, (event.clientY - bounds.top) / bounds.height))
      setStickers((current) => current.map((sticker) => sticker.id === dragStickerRef.current ? { ...sticker, x, y } : sticker))
      dragRef.current = { x: event.clientX, y: event.clientY }
      return
    }
    if (step === 3 && dragPhotoRef.current) {
      setPan((current) => ({ x: Math.max(-1.5, Math.min(1.5, current.x + (event.clientX - dragRef.current!.x) / bounds.width)), y: Math.max(-1.5, Math.min(1.5, current.y + (event.clientY - dragRef.current!.y) / bounds.height)) }))
      dragRef.current = { x: event.clientX, y: event.clientY }
      return
    }
    const deltaX = event.clientX - dragRef.current.x
    const deltaY = event.clientY - dragRef.current.y
    setPan((current) => ({ x: Math.max(-1.5, Math.min(1.5, current.x + deltaX / bounds.width)), y: Math.max(-1.5, Math.min(1.5, current.y + deltaY / bounds.height)) }))
    dragRef.current = { x: event.clientX, y: event.clientY }
  }

  function endCrop(event: React.PointerEvent<HTMLDivElement>) {
    if (resizeRef.current?.pointerId === event.pointerId) resizeRef.current = null
    pointerPointsRef.current.delete(event.pointerId)
    if (pointerPointsRef.current.size < 2) pinchRef.current = null
    const remaining = Array.from(pointerPointsRef.current.values())[0]
    dragRef.current = remaining ?? null
    setDragging(Boolean(remaining))
    if (!remaining) dragStickerRef.current = null
    if (!remaining) dragPhotoRef.current = false
  }

  function startOver() {
    stopStream(streamRef.current)
    streamRef.current = null
    sourceRef.current = null
    undoStackRef.current = []
    redoStackRef.current = []
    lastSnapshotRef.current = ''
    setSourceReady(false)
    const preview = previewRef.current?.getContext('2d')
    if (preview && previewRef.current) preview.clearRect(0, 0, previewRef.current.width, previewRef.current.height)
    setThumbnailUrl('')
    setCameraOn(false)
    setCameraError('')
    setStatus('')
    setStep(0)
    setZoom(1); setPan({ x: 0, y: 0 }); setRotation(0); setStraighten(0); setFlipped(false); setAspect('Frame fit')
    setFilterName('Original'); setIntensity(100); setBrightness(100); setContrast(100); setSaturation(100); setWarmth(0); setVignette(0)
    setBlend(60); setGradientStyle('Balanced'); setDarkness('Off'); setFrameStyle('official'); setNameChip(false); setName(initialName.slice(0, 30)); setStickers([]); setSelectedStickerId(null)
    setHistoryVersion((version) => version + 1)
  }

  function changeZoom(delta: number) {
    setZoom((value) => Math.max(1, Math.min(4, value + delta)))
  }

  async function loadImage(file: File) {
    try {
      let bitmap: ImageBitmap | HTMLImageElement
      try {
        bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      } catch {
        const url = URL.createObjectURL(file)
        bitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
          const image = new Image()
          image.onload = () => resolve(image)
          image.onerror = () => reject(new Error('IMAGE_DECODE_FAILED'))
          image.src = url
        }).finally(() => URL.revokeObjectURL(url))
      }
      const bitmapWidth = bitmap.width
      const bitmapHeight = bitmap.height
      const scale = Math.min(1, 3000 / Math.max(bitmapWidth, bitmapHeight))
      const source = document.createElement('canvas')
      source.width = Math.round(bitmapWidth * scale)
      source.height = Math.round(bitmapHeight * scale)
      source.getContext('2d')?.drawImage(bitmap, 0, 0, source.width, source.height)
      makeThumbnail(source)
      if ('close' in bitmap) bitmap.close()
      sourceRef.current = source
      setSourceReady(true)
      setStep(1)
      setCameraError('')
    } catch {
      setCameraError('This image could not be opened. Try another image or use a current browser.')
    }
  }

  async function startCamera(mode = facingMode) {
    setCameraError('')
    stopStream(streamRef.current)
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) throw new Error('CAMERA_UNAVAILABLE')
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: mode }, audio: false })
      streamRef.current = stream
      setFacingMode(mode)
      setCameraOn(true)
      if (videoRef.current) videoRef.current.srcObject = stream
    } catch {
      setCameraOn(false)
      setCameraError(window.isSecureContext ? 'Camera access is unavailable or was denied. Upload a photo from your gallery instead.' : 'Camera access requires HTTPS. Upload a photo from your gallery instead.')
    }
  }

  useEffect(() => {
    if (cameraOn && videoRef.current && streamRef.current) videoRef.current.srcObject = streamRef.current
  }, [cameraOn])

  function takePhoto() {
    const video = videoRef.current
    if (!video || !video.videoWidth) return
    const source = document.createElement('canvas')
    const scale = Math.min(1, 3000 / Math.max(video.videoWidth, video.videoHeight))
    source.width = Math.round(video.videoWidth * scale)
    source.height = Math.round(video.videoHeight * scale)
    source.getContext('2d')?.drawImage(video, 0, 0, source.width, source.height)
    makeThumbnail(source)
    sourceRef.current = source
    stopStream(streamRef.current)
    streamRef.current = null
    setCameraOn(false)
    setSourceReady(true)
    setStep(1)
  }

  async function renderFullSize(): Promise<HTMLCanvasElement | null> {
    if (!sourceRef.current || (frameStyle === 'official' && !frame)) return null
    await document.fonts.ready
    const canvas = document.createElement('canvas')
    canvas.width = 1080
    canvas.height = 1350
    const context = canvas.getContext('2d')
    if (!context) return null
    drawPhoto(context, canvas.width, canvas.height)
    return canvas
  }

  async function downloadImage() {
    const canvas = await renderFullSize()
    if (!canvas) return setStatus('The official frame is not available yet, so the finished image cannot be exported.')
    canvas.toBlob((blob) => {
      if (!blob) return setStatus('The PNG could not be created. Please try again.')
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `run-free-${name.trim().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'photo'}.png`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setStatus('Your PNG is ready to share.')
    }, 'image/png')
  }

  async function shareImage() {
    try {
      const canvas = await renderFullSize()
      if (!canvas) return setStatus('The official frame is not available yet, so the finished image cannot be shared.')
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!blob) return setStatus('The PNG could not be created. Please try again.')
      const file = new File([blob], 'run-free-photo.png', { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: caption, url: SITE_URL })
      else setStatus('File sharing is not available in this browser. Download your PNG instead.')
    } catch { setStatus('Sharing was cancelled or is unavailable. You can still download your PNG.') }
  }

  async function postToLinkedIn() {
    if (navigator.canShare?.({ files: [new File([''], 'run-free.png', { type: 'image/png' })] })) {
      await shareImage()
      setStatus('Choose LinkedIn in your device share sheet.')
      return
    }
    downloadImage()
    try { await navigator.clipboard.writeText(caption) } catch { setStatus('Attach the image you just downloaded and copy the caption before posting.') }
    window.open(`https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(caption)}`, '_blank', 'noopener,noreferrer')
    setStatus('Attach the image you just downloaded and post. LinkedIn requires a manual image attachment on desktop.')
  }

  async function copyCaption() {
    try { await navigator.clipboard.writeText(caption); setStatus('Caption copied.') }
    catch { setStatus('Clipboard access is unavailable in this browser. Select and copy the caption manually.') }
  }

  const canAdvance = step === 0 ? sourceReady : true
  const canExport = frameStyle === 'classic' || Boolean(frame)

  return (
    <div className="studio-backdrop" role="presentation">
      <section className="photo-studio" role="dialog" aria-modal="true" aria-labelledby="studio-title" ref={dialogRef}>
        <header className="studio-header"><div><span className="studio-kicker">RUN FREE PHOTO STUDIO</span><h2 id="studio-title">Make your run yours.</h2></div><button className="studio-icon-button" type="button" onClick={closeStudio} aria-label="Close photo studio"><X /></button></header>
        <p className="studio-privacy">Your photo stays on your device. It is not uploaded anywhere.</p>
        <nav className="studio-steps" aria-label="Photo creation steps">{steps.map((label, index) => <button key={label} type="button" className={index === step ? 'studio-step active' : index < step ? 'studio-step complete' : 'studio-step'} onClick={() => index <= step && setStep(index)} disabled={index > step}><span>{index < step ? <Check /> : index + 1}</span>{label}</button>)}</nav>
        <div className="studio-body" key={step}>
            <div className={`studio-preview-wrap ${step === 1 ? 'crop-active' : ''} ${step === 3 ? 'frame-position-active' : ''} ${dragging ? 'is-dragging' : ''}`} onPointerDown={beginCrop} onPointerMove={moveCrop} onPointerUp={endCrop} onPointerCancel={endCrop} onWheel={(event) => { if (step === 1 || step === 3) { event.preventDefault(); changeZoom(-Math.sign(event.deltaY) * .08) } }}>
              <canvas ref={previewRef} className="studio-preview" aria-label="Preview of your RUN FREE photo" />
              {!sourceReady && <div className="studio-preview-empty"><ImagePlus aria-hidden="true" /><strong>Your photo preview</strong></div>}
              {step === 1 && <div className={`crop-selection ${aspect === 'Circle' ? 'crop-circle' : ''} ${aspect === 'Free' ? 'crop-free' : ''}`} style={{ height: `min(${84 / zoom}%, 540px)`, ...(aspect !== 'Free' && aspectRatios[aspect] ? { aspectRatio: String(aspectRatios[aspect]) } : {}) }} role="group" aria-label={`${aspect} crop guide`}>{['top-left', 'top', 'top-right', 'right', 'bottom-right', 'bottom', 'bottom-left', 'left'].map((handle) => <button key={handle} type="button" className={`crop-handle crop-handle-${handle}`} data-crop-handle={handle} aria-label={`Resize crop from ${handle}`} />)}</div>}
              {dragging && <div className="crop-thirds" aria-hidden="true"><i /><i /><b /><b /></div>}
              {sourceReady && step === 1 && showFaceGuide && <div className="face-guide" aria-hidden="true" />}
            </div>
          <div className="studio-controls">
            {step === 0 && <div className="studio-panel"><h3>Choose your photo</h3>{cameraOn ? <><div className="camera-preview"><video ref={videoRef} autoPlay playsInline muted className={facingMode === 'user' ? 'mirrored' : ''} /><div className="camera-controls"><button type="button" onClick={() => void startCamera(facingMode === 'user' ? 'environment' : 'user')}>Switch camera</button><button type="button" className="shutter-button" onClick={takePhoto} aria-label="Take photo"><Camera /></button></div></div><button type="button" className="studio-text-button" onClick={() => { stopStream(streamRef.current); streamRef.current = null; setCameraOn(false) }}>Cancel camera</button></> : <div className="studio-source-actions"><button type="button" onClick={() => void startCamera()}><Camera /> Take photo</button><label className="studio-upload-button"><Upload /> Upload from gallery<input type="file" accept="image/*" onChange={(event) => { const file = event.target.files?.[0]; if (file) void loadImage(file); event.currentTarget.value = '' }} /></label></div>}{cameraError && <p className="studio-error" role="alert">{cameraError}</p>}</div>}
            {step === 1 && <div className="studio-panel"><h3>Crop your photo</h3><div className="studio-pill-list">{Object.keys(aspectRatios).map((preset) => <button key={preset} type="button" className={aspect === preset ? 'selected' : ''} onClick={() => setAspect(preset)}>{preset}</button>)}</div><label className="studio-range">Zoom <input type="range" min="1" max="4" step=".01" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /><output>{zoom.toFixed(1)}×</output></label><div className="studio-tool-row"><button type="button" onClick={() => setRotation((value) => value - 90)}><RotateCcw /> Rotate left</button><button type="button" onClick={() => setRotation((value) => value + 90)}><RotateCw /> Rotate right</button><button type="button" onClick={() => setFlipped((value) => !value)}><FlipHorizontal /> Flip</button></div><label className="studio-range">Straighten <input type="range" min="-45" max="45" value={straighten} onChange={(event) => setStraighten(Number(event.target.value))} /><output>{straighten}°</output></label><button type="button" className="studio-text-button" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); setRotation(0); setStraighten(0); setFlipped(false); setAspect('Frame fit') }}>Reset crop</button><p className="studio-muted">Frame fit exports at 1080 × 1350 (4:5). Drag the image to reposition it; pinch, use the slider, or scroll to zoom.</p></div>}
            {step === 2 && <div className="studio-panel"><h3>Filters &amp; adjustments</h3><div className="filter-strip">{presets.map((preset) => (
  <button key={preset} type="button" className={filterName === preset ? 'selected' : ''} onClick={() => setFilterName(preset)}>
    <span className="filter-swatch" style={{ backgroundImage: thumbnailUrl ? `url("${thumbnailUrl}")` : undefined, filter: presetFilters[preset] }} />
    {preset}
  </button>
))}</div><label className="studio-range">Intensity <input type="range" min="0" max="100" value={intensity} onChange={(event) => setIntensity(Number(event.target.value))} /><output>{intensity}%</output></label>{([['Brightness', brightness, setBrightness], ['Contrast', contrast, setContrast], ['Saturation', saturation, setSaturation]] as const).map(([label, value, setValue]) => <label className="studio-range" key={label} onClick={(event) => { if (event.target === event.currentTarget) setValue(100) }}>{label} <input type="range" min="0" max="200" value={value} onChange={(event) => setValue(Number(event.target.value))} /><output>{value}%</output></label>)}{([['Warmth', warmth, setWarmth], ['Vignette', vignette, setVignette]] as const).map(([label, value, setValue]) => <label className="studio-range" key={label} onClick={(event) => { if (event.target === event.currentTarget) setValue(0) }}>{label} <input type="range" min="-100" max="100" value={value} onChange={(event) => setValue(Number(event.target.value))} /><output>{value}</output></label>)}<div className="studio-tool-row"><button type="button" onPointerDown={() => setCompare(true)} onPointerUp={() => setCompare(false)} onPointerLeave={() => setCompare(false)} onKeyDown={(event) => event.key === ' ' && setCompare(true)} onKeyUp={() => setCompare(false)}>Compare</button><button type="button" onClick={() => { setFilterName('Original'); setIntensity(100); setBrightness(100); setContrast(100); setSaturation(100); setWarmth(0); setVignette(0) }}>Reset all</button></div></div>}
            {step === 3 && (
              <div className="studio-panel">
                <h3>Frame &amp; finishing</h3>
                <div className="studio-pill-list">
                  <button type="button" className={frameStyle === 'official' ? 'selected' : ''} onClick={() => setFrameStyle('official')}>Official frame</button>
                  <button type="button" className={frameStyle === 'classic' ? 'selected' : ''} onClick={() => setFrameStyle('classic')}>Classic Blue</button>
                </div>
                {frameError && frameStyle === 'official' && <p className="studio-error" role="alert">{frameError} Classic Blue remains available.</p>}
                <label className="studio-range">Photo position zoom <input type="range" min="1" max="4" step=".01" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /><output>{zoom.toFixed(1)}×</output></label>
                <label className="studio-range">Blend <input type="range" min="0" max="100" value={blend} onChange={(event) => setBlend(Number(event.target.value))} /><output>{blend}%</output></label>
                <div className="studio-pill-list">{(['Subtle', 'Balanced', 'Cinematic'] as const).map((style) => <button key={style} type="button" className={gradientStyle === style ? 'selected' : ''} onClick={() => setGradientStyle(style)}>{style}</button>)}</div>
                <label className="studio-select-label">Photo darkness<select value={darkness} onChange={(event) => setDarkness(event.target.value as typeof darkness)}><option>Off</option><option>Light</option><option>Medium</option></select></label>
                <label className="studio-toggle"><input type="checkbox" checked={nameChip} onChange={(event) => setNameChip(event.target.checked)} /><span>Name chip</span></label>
                {nameChip && <label className="studio-select-label">Name<input value={name} onChange={(event) => setName(event.target.value.slice(0, 30))} maxLength={30} placeholder="Your name" /></label>}
                <div className="sticker-tools">
                  <div className="sticker-tools-heading"><b>Stickers</b><span>{stickers.length}/6</span></div>
                  <div className="sticker-tray">{([['runner', 'Runner'], ['medal', 'Medal'], ['drop', 'Water drop'], ['burst', 'Star burst'], ['streak', 'Lime streak']] as const).map(([kind, label]) => <button type="button" key={kind} onClick={() => addSticker(kind)} disabled={stickers.length >= 6}>{label}</button>)}</div>
                  {selectedStickerId && <div className="sticker-keyboard-tools" role="group" aria-label="Selected sticker controls">
                    <span>Selected sticker</span>
                    <button type="button" aria-label="Move sticker left" onClick={() => setStickers((current) => current.map((sticker) => sticker.id === selectedStickerId ? { ...sticker, x: Math.max(.04, sticker.x - .02) } : sticker))}>←</button>
                    <button type="button" aria-label="Move sticker right" onClick={() => setStickers((current) => current.map((sticker) => sticker.id === selectedStickerId ? { ...sticker, x: Math.min(.96, sticker.x + .02) } : sticker))}>→</button>
                    <button type="button" aria-label="Move sticker up" onClick={() => setStickers((current) => current.map((sticker) => sticker.id === selectedStickerId ? { ...sticker, y: Math.max(.04, sticker.y - .02) } : sticker))}>↑</button>
                    <button type="button" aria-label="Move sticker down" onClick={() => setStickers((current) => current.map((sticker) => sticker.id === selectedStickerId ? { ...sticker, y: Math.min(.96, sticker.y + .02) } : sticker))}>↓</button>
                    <button type="button" onClick={() => setStickers((current) => current.map((sticker) => sticker.id === selectedStickerId ? { ...sticker, scale: Math.max(.05, sticker.scale - .01) } : sticker))}>− size</button>
                    <button type="button" onClick={() => setStickers((current) => current.map((sticker) => sticker.id === selectedStickerId ? { ...sticker, scale: Math.min(.25, sticker.scale + .01) } : sticker))}>+ size</button>
                    <button type="button" onClick={() => setStickers((current) => current.map((sticker) => sticker.id === selectedStickerId ? { ...sticker, rotation: sticker.rotation - 15 } : sticker))}>Rotate left</button>
                    <button type="button" onClick={() => setStickers((current) => current.map((sticker) => sticker.id === selectedStickerId ? { ...sticker, rotation: sticker.rotation + 15 } : sticker))}>Rotate right</button>
                    <button type="button" onClick={() => { setStickers((current) => current.filter((sticker) => sticker.id !== selectedStickerId)); setSelectedStickerId(null) }}>Delete</button>
                  </div>}
                </div>
                <div className="studio-history" data-history-version={historyVersion}>
                  <button type="button" className="studio-tool-button" onClick={undoEdit} disabled={!undoStackRef.current.length} aria-label={`Undo (${undoStackRef.current.length})`}><Undo2 /> Undo</button>
                  <button type="button" className="studio-tool-button" onClick={redoEdit} disabled={!redoStackRef.current.length} aria-label={`Redo (${redoStackRef.current.length})`}><Redo2 /> Redo</button>
                  <button type="button" className="studio-tool-button" onClick={() => { setFrameStyle('official'); setBlend(60); setGradientStyle('Balanced'); setDarkness('Off'); setNameChip(false); setName(initialName.slice(0, 30)); setStickers([]); setSelectedStickerId(null) }}>Reset frame</button>
                </div>
              </div>
            )}
            {step === 4 && <div className="studio-panel"><h3>Share your RUN FREE photo</h3><label className="studio-select-label">Caption<textarea rows={5} value={caption} onChange={(event) => setCaption(event.target.value)} /></label><div className="studio-share-actions"><button type="button" onClick={downloadImage} disabled={!canExport}><Download /> Download PNG</button>{typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && <button type="button" onClick={() => void shareImage()} disabled={!canExport}><Share2 /> Share</button>}<button type="button" onClick={() => void postToLinkedIn()} disabled={!canExport}>Post on LinkedIn</button><a href={`https://wa.me/?text=${encodeURIComponent(`${caption} ${SITE_URL}`)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a><button type="button" onClick={() => void copyCaption()}>Copy caption</button></div>{status && <p className="studio-status" role="status">{status}</p>}<p className="studio-muted">On desktop, attach the image you downloaded to LinkedIn manually.</p><button type="button" className="studio-text-button" onClick={() => { setStep(3); setStatus('') }}>Back to frame</button><button type="button" className="studio-text-button" onClick={startOver}>Start over</button></div>}
          </div>
        </div>
        <footer className="studio-footer"><button type="button" className="studio-back-button" onClick={() => step === 0 ? closeStudio() : setStep((value) => value - 1)}>{step === 0 ? <><X /> Close</> : <><ArrowLeft /> Back</>}</button><span>{step + 1} of 5</span>{step < 4 ? <button type="button" className="studio-next-button" onClick={() => setStep((value) => Math.min(4, value + 1))} disabled={!canAdvance || (step === 3 && !canExport)}>{step === 0 ? 'Choose photo' : 'Next'} <ArrowRight /></button> : <button type="button" className="studio-next-button" onClick={() => { setStep(3); setStatus('') }}><ChevronLeft /> Back to frame</button>}</footer>
      </section>
    </div>
  )
}
