interface AuroraBand {
  hue: number
  hueShift: number
  strength: number
  heightOffset: number
}

export interface AuroraPattern {
  speed: number
  amplitude: number
  folds: number
  ribFrequency: number
  length: number
  bands: readonly AuroraBand[]
}

export const auroraPatterns = {
  cold: {
    label: 'Azul polar', description: 'Ondas anchas y lentas', swatch: 'linear-gradient(115deg,#355ed9,#81f2ed)',
    motion: { speed: .00046, amplitude: .105, folds: 8, ribFrequency: .32, length: .24, bands: [
      { hue: 207, hueShift: -39, strength: .91, heightOffset: 0 },
      { hue: 222, hueShift: -14, strength: .67, heightOffset: .13 },
    ] },
  },
  warm: {
    label: 'Olas doradas', description: 'Cintas de cobre y oro', swatch: 'linear-gradient(115deg,#b64140,#ffd177)',
    motion: { speed: .00068, amplitude: .128, folds: 10, ribFrequency: .25, length: .18, bands: [
      { hue: 14, hueShift: 34, strength: .94, heightOffset: 0 },
      { hue: 346, hueShift: 27, strength: .73, heightOffset: .2 },
    ] },
  },
  violet: {
    label: 'Pulso ultravioleta', description: 'Pliegues cortos y rítmicos', swatch: 'linear-gradient(115deg,#8e54ef,#ee83d9,#6dd2ff)',
    motion: { speed: .00103, amplitude: .075, folds: 17, ribFrequency: .55, length: .15, bands: [
      { hue: 245, hueShift: 65, strength: .9, heightOffset: -.04 },
      { hue: 298, hueShift: -35, strength: .65, heightOffset: .097 },
      { hue: 190, hueShift: 25, strength: .56, heightOffset: .23 },
    ] },
  },
}
export type AuroraPatternId = keyof typeof auroraPatterns
export const defaultAuroraPattern: AuroraPatternId = 'cold'
export const isAuroraPattern = (value: unknown): value is AuroraPatternId =>
  typeof value === 'string' && Object.hasOwn(auroraPatterns, value)

function makeRibbons(pattern: AuroraPattern) {
  return pattern.bands.map(band => Array.from({ length: 24 }, (_, index) => {
    const strip = document.createElement('canvas')
    strip.width = 1
    strip.height = 128
    const ink = strip.getContext('2d')!
    const hue = band.hue + band.hueShift * index / 23
    const light = ink.createLinearGradient(0, 0, 0, strip.height)
    light.addColorStop(0, `hsla(${hue},82%,62%,0)`)
    light.addColorStop(.65, `hsla(${hue + 22},84%,59%,.23)`)
    light.addColorStop(.94, `hsla(${hue},92%,65%,.73)`)
    light.addColorStop(1, `hsla(${hue},88%,56%,0)`)
    ink.fillStyle = light
    ink.fillRect(0, 0, strip.width, strip.height)
    return strip
  }))
}

export function mountAurora(canvas: HTMLCanvasElement, initiallyPaused: boolean, pattern: AuroraPattern) {
  const context = canvas.getContext('2d')
  if (!context) return
  const ribbons = makeRibbons(pattern)
  let phase = 0
  let previous = 0
  let frame: number | undefined
  let paused = initiallyPaused

  function paint() {
    const { width, height } = canvas
    const count = Math.ceil(width / 2)
    const entry = width < 600 ? .17 : .38
    context!.clearRect(0, 0, width, height)
    context!.globalCompositeOperation = 'screen'
    pattern.bands.forEach((band, index) => {
      for (let column = Math.floor(count * (entry - index * .035)); column < count; column++) {
        const u = column / count
        const taper = Math.min(1, Math.max(0, (u - entry + index * .035) * 3.8))
        const wave = Math.sin(pattern.folds * u + phase + index * .9) * pattern.amplitude
          + Math.sin(19 * u - phase * .7 + index) * .039
        const base = height * (.94 - .43 * u + wave + band.heightOffset)
        const rib = .6 + .4 * Math.sin(column * pattern.ribFrequency + phase * 2.15 + index)
        const length = height * (pattern.length + rib * .19 + index * .035)
        context!.globalAlpha = band.strength * taper * (.62 + rib * .38)
        const strip = ribbons[index][Math.floor(u * ribbons[index].length)]
        context!.drawImage(strip, column * width / count, base - length, width / count + 1, length + 9)
      }
    })
  }

  function tick(now: number) {
    if (previous) phase += Math.min(now - previous, 50) * pattern.speed
    previous = now
    paint()
    frame = requestAnimationFrame(tick)
  }

  function resize() {
    const width = Math.min(1450, canvas.clientWidth)
    if (!width || !canvas.clientHeight) return
    canvas.width = width
    canvas.height = Math.round(width * canvas.clientHeight / canvas.clientWidth)
    paint()
  }

  function syncAnimation() {
    if (paused || document.hidden) {
      if (frame !== undefined) cancelAnimationFrame(frame)
      frame = undefined
      previous = 0
    } else if (frame === undefined) frame = requestAnimationFrame(tick)
  }

  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  document.addEventListener('visibilitychange', syncAnimation)
  resize()
  syncAnimation()

  return {
    setPaused(next: boolean) {
      paused = next
      syncAnimation()
    },
    destroy() {
      observer.disconnect()
      document.removeEventListener('visibilitychange', syncAnimation)
      if (frame !== undefined) cancelAnimationFrame(frame)
    },
  }
}
