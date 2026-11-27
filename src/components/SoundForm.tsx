import { useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { Check, Keyboard, Plus, X } from 'lucide-react'
import { db } from '../db.ts'
import { colors, errorText, normalizeTags, shortcutPattern, type Sound } from '../model.ts'
import { Dialog } from './dialog.tsx'

const tagKey = (tag: string) => tag.normalize('NFC').toLocaleLowerCase('es')
const searchKey = (tag: string) => tagKey(tag).normalize('NFD').replace(/\p{M}/gu, '')

export function SoundForm({ sound, sounds, close, notify }: {
  sound: Sound; sounds: Sound[]; close: () => void; notify: (message: string) => void
}) {
  const [form, setForm] = useState(sound)
  const [tags, setTags] = useState(() => [...new Set(sound.tags)])
  const [tagText, setTagText] = useState('')
  const [showTags, setShowTags] = useState(false)
  const tagInput = useRef<HTMLInputElement>(null)
  const tagInputId = useId()
  const formId = useId()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const patch = (change: Partial<Sound>) => setForm(value => ({ ...value, ...change }))
  const catalog = useMemo(() => {
    const choices = new Map<string, string>()
    for (const { tags } of sounds) {
      for (const tag of tags) {
        const key = tagKey(tag)
        if (!choices.has(key)) choices.set(key, tag)
      }
    }
    return choices
  }, [sounds])
  const selectedKeys = new Set(tags.map(tagKey))
  const options = [...catalog.values()].filter(tag =>
    !selectedKeys.has(tagKey(tag)) && searchKey(tag).includes(searchKey(tagText.trim())))
    .sort((a, b) => a.localeCompare(b, 'es'))
  const typed = normalizeTags(tagText)
  const additions = typed.filter(tag => !selectedKeys.has(tagKey(tag)))
  const canCreate = additions.some(tag => !catalog.has(tagKey(tag)))

  function withTags(values: string[]) {
    const keys = new Set(selectedKeys)
    const next = [...tags]
    for (const value of values) {
      const key = tagKey(value)
      if (keys.has(key)) continue
      keys.add(key)
      next.push(catalog.get(key) ?? value)
    }
    return next
  }

  function addTags(values: string[]) {
    setTags(withTags(values))
    setTagText('')
    tagInput.current?.focus()
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (!form.name.trim()) return setError('El nombre es obligatorio.')
    if (form.shortcut && !shortcutPattern.test(form.shortcut)) return setError('Usa una letra de A a Z o un número.')
    setBusy(true)
    try {
      await db.transaction('rw', db.sounds, async () => {
        const duplicate = form.shortcut && await db.sounds.filter(item => item.id !== sound.id && item.shortcut === form.shortcut).first()
        if (duplicate) throw new Error(`El atajo ${form.shortcut.toUpperCase()} ya está asignado a «${duplicate.name}».`)
        const changed = await db.sounds.update(sound.id, {
          name: form.name.trim(), emoji: form.emoji.trim(), color: form.color, volume: form.volume,
          shortcut: form.shortcut, tags: withTags(typed), url: form.url.trim(), notes: form.notes,
        })
        if (!changed) throw new Error('El sonido ya no existe.')
      })
      notify('Sonido actualizado.')
      close()
    } catch (reason) { setError(errorText(reason)) }
    finally { setBusy(false) }
  }

  return <Dialog title="Editar sonido" close={() => { if (!busy) close() }} actions={<>
    {error && <p className="error-text" role="alert">{error}</p>}
    <div className="dialog-actions">
      <button type="button" className="btn secondary" disabled={busy} onClick={close}>Cancelar</button>
      <button type="submit" form={formId} className="btn primary" disabled={busy}>Guardar cambios</button>
    </div>
  </>}>
    <form id={formId} onSubmit={save}>
      <fieldset disabled={busy} className="form-grid">
        <label className="wide">Nombre<input autoFocus required maxLength={120} value={form.name} onChange={event => patch({ name: event.target.value })}/></label>
        <label>Emoji<input placeholder="🔊" maxLength={16} value={form.emoji} onChange={event => patch({ emoji: event.target.value })}/></label>
        <label>Atajo<input placeholder="Ej. K" maxLength={1} value={form.shortcut.toUpperCase()} onChange={event => patch({ shortcut: event.target.value.toLowerCase() })}/></label>
        <div className="wide">
          <span className="label-text">Color del pad</span>
          <div className="palette">{colors.map(color => <button type="button" className="swatch" style={{ background: color }} key={color}
            aria-label={`Color ${color}`} aria-pressed={color === form.color} onClick={() => patch({ color })}>{color === form.color && <Check size={15}/>}</button>)}
            <input type="color" aria-label="Color personalizado" value={form.color} onChange={event => patch({ color: event.target.value })}/>
          </div>
        </div>
        <label className="wide">Volumen · {Math.round(form.volume * 100)} %<input type="range" min={0} max={1} step={0.01} value={form.volume} onChange={event => patch({ volume: event.target.valueAsNumber })}/></label>
        <div className="wide tag-field" onFocus={() => setShowTags(true)}>
          <label htmlFor={tagInputId}>Etiquetas</label>
          {!!tags.length && <div className="selected-tags" aria-label="Etiquetas asignadas">
            {tags.map(tag => <button key={tag} type="button" className="tag tag-chip" aria-label={`Quitar etiqueta ${tag}`}
              onClick={() => { setTags(tags.filter(value => value !== tag)); tagInput.current?.focus() }}>
              <span>{tag}</span><X size={13}/>
            </button>)}
          </div>}
          <input id={tagInputId} ref={tagInput} type="search" maxLength={4096} autoComplete="off"
            placeholder="Buscar o crear una etiqueta…" value={tagText}
            onChange={event => setTagText(event.target.value)}
            onKeyDown={event => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
              event.preventDefault()
              if (additions.length) addTags(additions)
            }}/>
          {showTags && <>
            {!!options.length && <div className="tag-options" role="group" aria-label="Etiquetas existentes">
              {options.map(tag => <button key={tag} type="button" onClick={() => addTags([tag])}>
                <Plus size={14}/><span>{tag}</span>
              </button>)}
            </div>}
            {!!additions.length && (canCreate || typed.length > 1) && <button type="button" className="btn secondary tag-create"
              onClick={() => addTags(additions)}><Plus size={15}/><span>{typed.length === 1 ? `Crear «${typed[0]}»` : 'Añadir etiquetas escritas'}</span></button>}
          </>}
        </div>
        <label className="wide">URL de origen<input type="url" maxLength={2048} placeholder="https://…" value={form.url} onChange={event => patch({ url: event.target.value })}/></label>
        <label className="wide">Notas<textarea maxLength={8192} rows={2} value={form.notes} onChange={event => patch({ notes: event.target.value })}/></label>
      </fieldset>
      <p className="hint icon-text"><Keyboard size={17}/> El atajo funciona mientras esta aplicación tiene el foco.</p>
    </form>
  </Dialog>
}
