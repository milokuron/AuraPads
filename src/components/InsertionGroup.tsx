import { useCallback, useRef, useState, type ReactNode } from 'react'
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDndContext, useDraggable,
  useDroppable, useSensor, useSensors, type ClientRect, type CollisionDetection, type KeyboardCoordinateGetter } from '@dnd-kit/core'

const center = (rect: ClientRect) => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
const insertionGap = 24

const keyboardCoordinates = (ids: string[], getTarget: () => string | undefined, setTarget: (id: string) => void): KeyboardCoordinateGetter =>
  (event, { context, currentCoordinates }) => {
    const step = event.code === 'ArrowUp' || event.code === 'ArrowLeft' ? -1
      : event.code === 'ArrowDown' || event.code === 'ArrowRight' ? 1 : 0
    if (!step || !context.active || !context.collisionRect) return
    event.preventDefault()
    const target = ids[ids.indexOf(getTarget() ?? String(context.active.id)) + step]
    const rect = context.droppableRects.get(target)
    if (!rect) return
    setTarget(target)
    const current = center(context.collisionRect)
    const next = center(rect)
    return { x: currentCoordinates.x + next.x - current.x, y: currentCoordinates.y + next.y - current.y }
  }

function collisionFor(ids: string[], getKeyboardTarget: () => string | undefined): CollisionDetection {
  return args => {
    const pointer = args.pointerCoordinates
    if (!pointer) {
      const id = getKeyboardTarget() ?? String(args.active.id)
      return [{ id, data: { after: ids.indexOf(id) > ids.indexOf(String(args.active.id)) } }]
    }
    const targets = ids.flatMap(id => {
      const rect = args.droppableRects.get(id)
      return rect ? [{ id, rect }] : []
    })
    const board = targets.reduce((bounds, { rect }) => ({
      left: Math.min(bounds.left, rect.left), right: Math.max(bounds.right, rect.right),
      top: Math.min(bounds.top, rect.top), bottom: Math.max(bounds.bottom, rect.bottom),
    }), { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity })
    if (pointer.x < board.left || pointer.x > board.right || pointer.y < board.top || pointer.y > board.bottom) return []
    let nearest: typeof targets[number] | undefined
    let distance = Infinity
    for (const target of targets) {
      const { rect } = target
      const dx = Math.max(rect.left - pointer.x, pointer.x - rect.right, 0)
      const dy = Math.max(rect.top - pointer.y, pointer.y - rect.bottom, 0)
      const square = dx * dx + dy * dy
      if (square < distance) {
        distance = square
        nearest = target
      }
    }
    if (!nearest || distance > insertionGap ** 2) return []
    const { rect, id } = nearest
    const across = targets.some(item => item.id !== id && Math.abs(item.rect.top - rect.top) < 2)
    const after = pointer.y < rect.top ? false : pointer.y > rect.bottom ? true
      : across ? pointer.x > center(rect).x : pointer.y > center(rect).y
    return [{ id, data: { after, side: across && pointer.y >= rect.top && pointer.y <= rect.bottom } }]
  }
}

export function InsertionGroup({ ids, describe, move, previewIcon, children }: {
  ids: string[]
  describe: (id: string) => string
  move: (id: string, target: string, after: boolean) => void
  previewIcon?: ReactNode
  children: ReactNode
}) {
  const [dragged, setDragged] = useState<string>()
  const keyboardTarget = useRef<string | undefined>(undefined)
  const getKeyboardTarget = () => keyboardTarget.current
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keyboardCoordinates(ids, getKeyboardTarget, id => { keyboardTarget.current = id }) }))
  return <DndContext sensors={sensors} collisionDetection={collisionFor(ids, getKeyboardTarget)}
    onDragStart={({ active }) => setDragged(String(active.id))}
    onDragCancel={() => { setDragged(undefined); keyboardTarget.current = undefined }}
    onDragEnd={({ active, over, collisions }) => {
      setDragged(undefined)
      const id = String(active.id)
      const selected = keyboardTarget.current
      keyboardTarget.current = undefined
      if (selected && selected !== id) move(id, selected, ids.indexOf(selected) > ids.indexOf(id))
      else if (!selected && over && active.id !== over.id) move(id, String(over.id), Boolean(collisions?.[0]?.data?.after))
    }}
    accessibility={{
      screenReaderInstructions: { draggable: 'Pulsa Espacio para tomar el elemento. Usa las flechas para cambiar de posición. Pulsa Espacio para soltar o Escape para cancelar.' },
      announcements: {
        onDragStart: ({ active }) => `${describe(String(active.id))} seleccionado para mover.`,
        onDragOver: ({ over }) => over ? `Destino: ${describe(String(over.id))}.` : 'Sin destino.',
        onDragEnd: ({ over }) => over ? 'Movimiento terminado.' : 'Movimiento cancelado.',
        onDragCancel: () => 'Movimiento cancelado.',
      },
    }}>
    {children}
    <DragOverlay dropAnimation={null} style={{ pointerEvents: 'none' }}>
      {dragged && <div className="reorder-preview" aria-hidden="true">{previewIcon}{describe(dragged)}</div>}
    </DragOverlay>
  </DndContext>
}

export function useInsertionItem(id: string, disabled: boolean) {
  const draggable = useDraggable({ id, disabled })
  const droppable = useDroppable({ id, disabled })
  const { active, collisions, over } = useDndContext()
  const setDraggable = draggable.setNodeRef
  const setDroppable = droppable.setNodeRef
  const setNodeRef = useCallback((element: HTMLElement | null) => {
    setDraggable(element)
    setDroppable(element)
  }, [setDraggable, setDroppable])
  const insertion = active && active.id !== id && over?.id === id
    ? collisions?.[0]?.data?.after ? 'after' : 'before'
    : undefined
  return {
    setNodeRef,
    setActivatorNodeRef: draggable.setActivatorNodeRef,
    attributes: draggable.attributes,
    listeners: draggable.listeners,
    isDragging: draggable.isDragging,
    insertion,
    insertionSide: insertion && Boolean(collisions?.[0]?.data?.side) ? 'inline' : undefined,
  }
}
