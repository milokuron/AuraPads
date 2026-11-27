import { useEffect, useMemo, useRef, useState } from 'react'
import { AudioLines, Search } from 'lucide-react'
import { Button } from '@astryxdesign/core/Button'
import { CommandPalette, CommandPaletteInput } from '@astryxdesign/core/CommandPalette'
import { Kbd } from '@astryxdesign/core/Kbd'
import { compareSoundNames, searchableText } from '../dock-panels.ts'
import { formatDockDuration, type Sound } from '../model.ts'

export function QuickSearch({ sounds, play }: { sounds: Sound[]; play: (sound: Sound) => void }) {
  const [open, setOpen] = useState(false)
  const launcher = useRef<HTMLButtonElement>(null)
  const items = useMemo(() => sounds.map(sound => ({
    id: sound.id, label: sound.name, tags: sound.tags, duration: sound.duration,
    text: [sound.name, ...sound.tags].map(searchableText),
  })).sort((a, b) => compareSoundNames(a.label, b.label)), [sounds])
  const searchSource = useMemo(() => ({
    bootstrap: () => items.slice(0, 6),
    search: (query: string) => {
      const search = searchableText(query.trim())
      return items.filter(item => item.text.some(field => field.includes(search)))
    },
  }), [items])

  useEffect(() => {
    function shortcut(event: globalThis.KeyboardEvent) {
      if (event.key !== '/' || event.repeat || event.isComposing || event.defaultPrevented ||
        event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog:is([open], :popover-open)')) return
      const target = event.target
      if (target instanceof HTMLElement && (target.isContentEditable ||
        target.closest('input,textarea,select,[role="textbox"],[role="combobox"],[role="menu"]'))) return
      event.preventDefault()
      setOpen(true)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])

  return <>
    <Button ref={launcher} label="Buscar sonidos" aria-label="Buscar sonidos" icon={<Search size={17}/>} variant="secondary"
      className="nova-luminous-control" aria-keyshortcuts="/" endContent={<Kbd keys="/"/>} onClick={() => setOpen(true)}/>
    <CommandPalette isOpen={open} onOpenChange={next => {
      setOpen(next)
      if (!next) requestAnimationFrame(() => launcher.current?.focus({ preventScroll: true }))
    }} searchSource={searchSource} label="Buscar sonidos"
      input={<CommandPaletteInput label="Buscar por nombre o etiqueta" placeholder="Buscar por nombre o etiqueta…"/>}
      renderItem={item => <div className="nova-search-result"><AudioLines size={16}/><div><strong>{item.label}</strong>
        {item.tags.length > 0 && <small>{item.tags.join(' · ')}</small>}</div><small>{formatDockDuration(item.duration)}</small></div>}
      onValueChange={id => {
        const sound = sounds.find(item => item.id === id)
        if (sound) play(sound)
      }}/>
  </>
}
