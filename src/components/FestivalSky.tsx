import { useEffect, useRef, useSyncExternalStore } from 'react'
import { Pause, Play, Sparkles } from 'lucide-react'
import { DropdownMenu, DropdownMenuDivider, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem } from '@astryxdesign/core/DropdownMenu'
import { auroraPatterns, isAuroraPattern, mountAurora, type AuroraPatternId } from '../aurora.ts'

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

function subscribe(listener: () => void) {
  reducedMotion.addEventListener('change', listener)
  return () => reducedMotion.removeEventListener('change', listener)
}

export function FestivalSky({ paused, pattern }: { paused: boolean; pattern: AuroraPatternId }) {
  const reduced = useSyncExternalStore(subscribe, () => reducedMotion.matches)
  const canvas = useRef<HTMLCanvasElement>(null)
  const aurora = useRef<ReturnType<typeof mountAurora>>(undefined)
  const stopped = paused || reduced

  useEffect(() => {
    aurora.current = mountAurora(canvas.current!, true, auroraPatterns[pattern].motion)
    return () => aurora.current?.destroy()
  }, [pattern])
  useEffect(() => aurora.current?.setPaused(stopped), [pattern, stopped])

  return <div className="nova-sky" data-paused={stopped} data-pattern={pattern} aria-hidden="true"><canvas ref={canvas}/></div>
}

export interface FestivalBackgroundControls {
  paused: boolean
  toggle: () => void
  pattern: AuroraPatternId
  selectPattern: (pattern: AuroraPatternId) => void
}

export function FestivalMotion({ paused, toggle, compact, disabled, pattern, selectPattern }: FestivalBackgroundControls & {
  compact: boolean; disabled: boolean
}) {
  const reduced = useSyncExternalStore(subscribe, () => reducedMotion.matches)
  const current = auroraPatterns[pattern].label
  const controlLabel = `Patrón de aurora: ${current}`
  const motionLabel = reduced ? 'Fondo estático' : paused ? 'Reanudar fondo' : 'Pausar fondo'
  return <DropdownMenu alignment="end" menuWidth={246}
    button={{ label: compact ? controlLabel : current, 'aria-label': controlLabel, icon: <Sparkles size={15}/>,
      variant: 'secondary', className: 'nova-background-state', isIconOnly: compact, isDisabled: disabled }}>
    <DropdownMenuItem label={motionLabel} icon={paused ? <Play size={15}/> : <Pause size={15}/>}
      isDisabled={reduced} onClick={toggle}/>
    <DropdownMenuDivider/>
    <DropdownMenuRadioGroup label="Patrón de aurora" value={pattern} onChange={value => {
      if (isAuroraPattern(value)) selectPattern(value)
    }}>
      {Object.entries(auroraPatterns).map(([value, option]) => <DropdownMenuRadioItem key={value} value={value}
        label={<span className="nova-aurora-label"><span className="nova-aurora-swatch" style={{ background: option.swatch }} aria-hidden="true"/>{option.label}</span>}
        description={option.description}/>)}
    </DropdownMenuRadioGroup>
  </DropdownMenu>
}
