import * as Y from 'yjs'
import { WebsocketProvider } from 'y-websocket'
import { useState, useEffect, useSyncExternalStore } from 'react'

export const doc = new Y.Doc()
export const objects = doc.getMap<Y.Map<any>>('objects')
export const room = new URLSearchParams(location.search).get('room') ?? 'formwork-alpha'

const BACKEND_URL = 'wss://multiplayer-backend-jx2a.onrender.com'
export const provider = new WebsocketProvider(BACKEND_URL, room, doc, { connect: true })
export const undoManager = new Y.UndoManager(objects)

export function addObject(
  type: string,
  x: number,
  y: number,
  color: string,
  strokeWidth: number = 4,
  width: number = type === 'note' ? 200 : 100,
  height: number = type === 'note' ? 150 : 100
) {
  const m = new Y.Map()
  const id = crypto.randomUUID()
  m.set('id', id)
  m.set('type', type); m.set('x', x); m.set('y', y)
  m.set('w', width)
  m.set('h', height)
  m.set('color', color); m.set('strokeWidth', strokeWidth)
  objects.set(id, m)
}

export function moveObject(id: string, x: number, y: number) {
  const m = objects.get(id); if (m) { m.set('x', x); m.set('y', y) }
}

export function updateText(id: string, text: string, fontStyle: string = 'normal') {
  const m = objects.get(id); if (m) { m.set('text', text); m.set('fontStyle', fontStyle) }
}

export function deleteObject(id: string) { objects.delete(id) }

export function addDrawLine(points: number[], color: string, strokeWidth: number) {
  const m = new Y.Map()
  const id = crypto.randomUUID()
  m.set('id', id)
  m.set('type', 'draw'); m.set('points', points); m.set('color', color); m.set('strokeWidth', strokeWidth)
  objects.set(id, m)
}

export function useObjects() {
  const [list, setList] = useState<Array<any>>([])
  useEffect(() => {
    const update = () => setList([...objects.entries()].map(([id, m]) => ({ id, ...m.toJSON() })))
    update(); objects.observeDeep(update)
    return () => objects.unobserveDeep(update)
  }, [])
  return list
}

function subscribeToStatus(onStoreChange: () => void) {
  const handleStatus = () => onStoreChange()
  provider.on('status', handleStatus)
  return () => { provider.off('status', handleStatus) }
}
export function useStatus() {
  const wsconnected = useSyncExternalStore(subscribeToStatus, () => provider.wsconnected)
  return wsconnected ? 'online' : 'offline'
}

export const awareness = provider.awareness
export function setCursor(x: number, y: number, selectedId: string | null) {
  awareness.setLocalStateField('cursor', { x, y, selectedId })
}

export function usePresence() {
  const [users, setUsers] = useState<any[]>([])
  useEffect(() => {
    const update = () => {
      const states = Array.from(awareness.getStates().entries())
      setUsers(states.map(([id, state]: any) => ({ id, ...state })).filter(u => u.id !== doc.clientID))
    }
    update(); awareness.on('change', update)
    return () => awareness.off('change', update)
  }, [])
  return users
}