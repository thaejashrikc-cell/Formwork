import { useState, useEffect, Fragment, useRef } from 'react'
import { Stage, Layer, Rect, Text, Line, Circle, RegularPolygon, Star } from 'react-konva'
import type { KonvaEventObject } from 'konva/lib/Node'
import {
  MousePointer2, StickyNote, Eye, Grid, FileText, User, PenTool, Type,
  ChevronDown, Wifi, WifiOff, Trash2, Undo2, Circle as CircleIcon,
  Triangle, X, Save, LogIn, Link, Brush, Maximize2
} from 'lucide-react'
import {
  addObject, moveObject, useObjects, updateText, undoManager, useStatus,
  provider, usePresence, setCursor, deleteObject, addDrawLine, awareness
} from './collab'

export default function App() {
  const objects = useObjects()
  const status = useStatus()
  const remoteUsers = usePresence()

  // Tools
  const [tool, setTool] = useState<'select' | 'note' | 'shape' | 'draw' | 'brush' | 'circle' | 'triangle' | 'star' | 'box'>('select')
  const [color, setColor] = useState('#4A90E2')
  const [strokeWidth, setStrokeWidth] = useState(4)
  const [brushSize, setBrushSize] = useState(8)
  const [fontStyle, setFontStyle] = useState('normal')

  // UI toggles
  const [showToolbar, setShowToolbar] = useState(true)
  const [gridType, setGridType] = useState<'grid-dots' | 'grid-lines' | 'grid-ruled'>('grid-dots')
  const [showShapes, setShowShapes] = useState(false)
  const [showFontMenu, setShowFontMenu] = useState(false)
  const [showBrushMenu, setShowBrushMenu] = useState(false)

  // Room
  const roomParam = new URLSearchParams(location.search).get('room')
  const [roomName = '', roomCode = ''] = roomParam?.split('-') ?? []
  const [showRoomModal, setShowRoomModal] = useState(() => !roomParam)

  // User / Files
  const [showLoginModal, setShowLoginModal] = useState(false)
  const [showFilesModal, setShowFilesModal] = useState(false)
  const [user, setUser] = useState<{ name: string; email: string } | null>(() => {
    const savedUser = localStorage.getItem('formwork_user')
    return savedUser ? JSON.parse(savedUser) : null
  })
  const [savedFiles, setSavedFiles] = useState<string[]>(() => {
    const files = localStorage.getItem('formwork_files') || sessionStorage.getItem('formwork_files')
    return files ? JSON.parse(files) : []
  })
  const [newFileName, setNewFileName] = useState('')

  // Drawing / interaction
  const [localLine, setLocalLine] = useState<number[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [textValue, setTextValue] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  // Shape sizing refs
  const shapeStartRef = useRef<{ x: number; y: number } | null>(null)
  const [tempShape, setTempShape] = useState<{ type: string; x: number; y: number; w: number; h: number } | null>(null)

  // Keep the user's name in collaborative presence.
  useEffect(() => {
    if (user) awareness.setLocalStateField('user', { name: user.name, color: '#5E352A' })
  }, [user])

  // Delete key handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.key === 'Backspace' || e.key === 'Delete') && selectedId && !editingId) {
        deleteObject(selectedId); setSelectedId(null)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [selectedId, editingId])

  // ---- Mouse handlers ----
  const handleMouseDown = (e: KonvaEventObject<MouseEvent>) => {
    if (editingId) { setEditingId(null); return }
    const stage = e.target.getStage()
    if (!stage) return
    const pointer = stage.getPointerPosition()
    if (!pointer) return

    if (tool === 'draw' || tool === 'brush') {
      setLocalLine([pointer.x, pointer.y])
    } else if (['note', 'circle', 'triangle', 'star', 'box'].includes(tool)) {
      if (tool === 'note') {
        addObject('note', pointer.x - 100, pointer.y - 75, color, strokeWidth)
        setTool('select'); setShowShapes(false)
      } else {
        // Drag to size shapes
        shapeStartRef.current = { x: pointer.x, y: pointer.y }
        setTempShape({ type: tool, x: pointer.x, y: pointer.y, w: 0, h: 0 })
      }
    } else if (e.target === stage) {
      setSelectedId(null)
    }
  }

  const handleMouseMove = (e: KonvaEventObject<MouseEvent>) => {
    const stage = e.target.getStage()
    const pointer = stage?.getPointerPosition()
    if (!pointer) return
    setCursor(pointer.x, pointer.y, selectedId)

    if (localLine.length > 0) {
      setLocalLine(prev => [...prev, pointer.x, pointer.y])
    }

    // Update temp shape sizing
    if (shapeStartRef.current && tempShape) {
      const start = shapeStartRef.current
      setTempShape({
        ...tempShape,
        x: Math.min(start.x, pointer.x),
        y: Math.min(start.y, pointer.y),
        w: Math.abs(pointer.x - start.x),
        h: Math.abs(pointer.y - start.y)
      })
    }
  }

  const handleMouseUp = () => {
    if (localLine.length > 0) {
      const size = tool === 'brush' ? brushSize : strokeWidth
      addDrawLine(localLine, color, size)
      setLocalLine([])
    }

    // Commit shape
    if (shapeStartRef.current && tempShape && tempShape.w > 5 && tempShape.h > 5) {
      addObject(tempShape.type, tempShape.x, tempShape.y, color, strokeWidth, tempShape.w, tempShape.h)
    }
    shapeStartRef.current = null
    setTempShape(null)
  }

  const handleSaveText = () => {
    if (editingId) { updateText(editingId, textValue, fontStyle); setEditingId(null) }
  }

  // ---- Login ----
  const handleLogin = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    const name = formData.get('name') as string
    const email = formData.get('email') as string
    if (!name || !email) return

    const userData = { name, email }
    setUser(userData)
    localStorage.setItem('formwork_user', JSON.stringify(userData))
    awareness.setLocalStateField('user', { name, color: '#5E352A' })
    setShowLoginModal(false)
  }

  // ---- Save File ----
  const saveFile = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newFileName.trim()) return
    const updated = [...savedFiles, newFileName.trim()]
    setSavedFiles(updated)
    
    if (user) {
      localStorage.setItem('formwork_files', JSON.stringify(updated))
    } else {
      sessionStorage.setItem('formwork_files', JSON.stringify(updated))
    }
    setNewFileName('')
  }

  // ---- Room Mechanics ----
  const createRoom = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    const name = (formData.get('roomName') as string)?.trim()
    if (!name) return
    const generatedCode = Math.random().toString(36).substring(2, 6).toUpperCase()
    window.location.href = `/?room=${encodeURIComponent(name)}-${generatedCode}`
  }

  const joinRoom = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    const name = (formData.get('joinName') as string)?.trim()
    const code = (formData.get('joinCode') as string)?.trim().toUpperCase()
    if (name && code) {
      window.location.href = `/?room=${encodeURIComponent(name)}-${code}`
    }
  }

  const copyLink = () => {
    navigator.clipboard.writeText(window.location.href)
    alert('Room link copied to clipboard!')
  }

  const toggleGrid = () => {
    if (gridType === 'grid-dots') setGridType('grid-lines')
    else if (gridType === 'grid-lines') setGridType('grid-ruled')
    else setGridType('grid-dots')
  }

  const editingObj = objects.find((o) => o.id === editingId)

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative', overflow: 'hidden' }}>
      
      {/* --- TOP BAR --- */}
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '60px', borderBottom: '2px solid var(--border-color)', display: 'flex', alignItems: 'center', padding: '0 20px', zIndex: 50, backgroundColor: 'var(--bg-color)' }}>
        <h1 style={{ margin: 0, fontFamily: "'Playfair Display', serif", fontStyle: 'italic', fontSize: '24px', color: 'var(--primary-brown)' }}>formwork.</h1>
        
        <div style={{ marginLeft: '30px', display: 'flex', gap: '10px', alignItems: 'center' }}>
          {roomName ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', background: 'white', padding: '5px 10px', borderRadius: '5px', border: '2px solid var(--border-color)' }}>
                <span style={{ fontWeight: 'bold', color: 'var(--primary-brown)' }}>{roomName}</span>
                <span style={{ background: 'var(--primary-brown)', color: 'white', padding: '2px 6px', borderRadius: '4px', fontSize: '12px' }}>#{roomCode}</span>
              </div>
              <button onClick={copyLink} style={{ padding: '5px 15px', background: 'var(--primary-brown)', color: 'white', borderRadius: '20px', border: 'none', fontSize: '12px', cursor: 'pointer', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '5px' }}><Link size={14}/> Copy Link</button>
            </>
          ) : (
            <button onClick={() => setShowRoomModal(true)} style={{ padding: '5px 15px', background: 'var(--primary-brown)', color: 'white', borderRadius: '20px', border: 'none', fontSize: '12px', cursor: 'pointer', fontWeight: 'bold' }}>Join / Create Room</button>
          )}
        </div>

        <div style={{ marginLeft: 'auto', display: 'flex', gap: 10, alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontFamily: 'DM Sans', fontWeight: 'bold', fontSize: '12px', color: status === 'online' ? '#2E7D6B' : '#D32F2F' }}>
            {status === 'online' ? <Wifi size={14} /> : <WifiOff size={14} />} {status}
          </div>
          <button onClick={() => { if(selectedId) { deleteObject(selectedId); setSelectedId(null); } }} disabled={!selectedId} style={{ padding: '8px', borderRadius: '50%', border: '2px solid var(--border-color)', background: selectedId ? '#ffcccc' : 'transparent', cursor: selectedId ? 'pointer' : 'not-allowed' }}><Trash2 size={16} color="var(--primary-brown)"/></button>
          <button onClick={() => undoManager.undo()} style={{ padding: '8px', borderRadius: '50%', border: '2px solid var(--border-color)', background: 'transparent', cursor: 'pointer' }}><Undo2 size={16} color="var(--primary-brown)"/></button>
          
          <button onClick={() => { if (status === 'online') provider.disconnect(); else provider.connect(); }} style={{ padding: '6px 12px', borderRadius: '20px', border: '2px solid var(--border-color)', background: 'transparent', color: 'var(--primary-brown)', fontWeight: 'bold', fontFamily: 'DM Sans', cursor: 'pointer', fontSize: '12px' }}>
            {status === 'online' ? 'Go offline' : 'Go online'}
          </button>
        </div>
      </div>

      {/* --- LEFT TOOLBARS --- */}
      <div style={{ position: 'absolute', top: '80px', left: '20px', display: 'flex', gap: '10px', zIndex: 40 }}>
        
        {/* LEFT WIDGET (Eye, Grid, File, User) */}
        <div style={{ backgroundColor: 'white', padding: '8px', borderRadius: '8px', border: '2px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '8px', boxShadow: '3px 3px 0px var(--primary-brown)', height: 'fit-content' }}>
          <button onClick={() => setShowToolbar(!showToolbar)} style={{ padding: 8, border: 'none', background: showToolbar ? 'var(--accent-blue)' : 'transparent', cursor: 'pointer', borderRadius: '4px' }}><Eye size={20} color="var(--primary-brown)"/></button>
          <button onClick={toggleGrid} style={{ padding: 8, border: 'none', background: 'transparent', cursor: 'pointer', borderRadius: '4px' }}><Grid size={20} color="var(--primary-brown)"/></button>
          <button onClick={() => setShowFilesModal(true)} style={{ padding: 8, border: 'none', background: 'transparent', cursor: 'pointer', borderRadius: '4px' }}><FileText size={20} color="var(--primary-brown)"/></button>
          <button onClick={() => setShowLoginModal(true)} style={{ padding: 8, border: 'none', background: user ? 'var(--accent-blue)' : 'transparent', cursor: 'pointer', borderRadius: '4px' }}><User size={20} color="var(--primary-brown)"/></button>
        </div>

        {/* TOOLS WIDGET */}
        {showToolbar && (
          <div style={{ backgroundColor: 'white', padding: '8px', borderRadius: '8px', border: '2px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '8px', boxShadow: '3px 3px 0px var(--primary-brown)', height: 'fit-content' }}>
            <button onClick={() => { setTool('select'); setShowShapes(false); }} style={{ padding: 8, border: 'none', background: tool === 'select' ? 'var(--accent-blue)' : 'transparent', cursor: 'pointer', borderRadius: '4px' }}><MousePointer2 size={20} color="var(--primary-brown)"/></button>
            <button onClick={() => { setTool('note'); setShowShapes(false); }} style={{ padding: 8, border: 'none', background: tool === 'note' ? 'var(--accent-blue)' : 'transparent', cursor: 'pointer', borderRadius: '4px' }}><StickyNote size={20} color="var(--primary-brown)"/></button>
            
            {/* Merged Shape Icon */}
            <div style={{ position: 'relative' }}>
              <button onClick={() => setShowShapes(!showShapes)} style={{ padding: 8, border: 'none', background: ['circle', 'triangle', 'star', 'box'].includes(tool) ? 'var(--accent-blue)' : 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', borderRadius: '4px' }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--primary-brown)" strokeWidth="2">
                  <circle cx="16" cy="16" r="6" />
                  <polygon points="8,18 4,6 12,6" />
                </svg>
                <ChevronDown size={12} color="var(--primary-brown)"/>
              </button>
              {showShapes && (
                <div style={{ position: 'absolute', left: '50px', top: '0', backgroundColor: 'white', border: '2px solid var(--border-color)', borderRadius: '8px', display: 'flex', flexDirection: 'column', padding: '5px', gap: '5px', boxShadow: '3px 3px 0px var(--primary-brown)', zIndex: 10 }}>
                  <button onClick={() => { setTool('box'); setShowShapes(false); }} style={{padding: 8, cursor: 'pointer', border: 'none', background: 'transparent'}}><Maximize2 size={20} color="var(--primary-brown)"/></button>
                  <button onClick={() => { setTool('circle'); setShowShapes(false); }} style={{padding: 8, cursor: 'pointer', border: 'none', background: 'transparent'}}><CircleIcon size={20} color="var(--primary-brown)"/></button>
                  <button onClick={() => { setTool('triangle'); setShowShapes(false); }} style={{padding: 8, cursor: 'pointer', border: 'none', background: 'transparent'}}><Triangle size={20} color="var(--primary-brown)"/></button>
                  <button onClick={() => { setTool('star'); setShowShapes(false); }} style={{padding: 8, cursor: 'pointer', border: 'none', background: 'transparent'}}><Star numPoints={5} innerRadius={5} outerRadius={10} color="var(--primary-brown)"/></button>
                </div>
              )}
            </div>

            <button onClick={() => { setTool('draw'); setShowShapes(false); }} style={{ padding: 8, border: 'none', background: tool === 'draw' ? 'var(--accent-blue)' : 'transparent', cursor: 'pointer', borderRadius: '4px' }}><PenTool size={20} color="var(--primary-brown)"/></button>
            
            {/* Brush Tool */}
            <div style={{ position: 'relative' }}>
              <button onClick={() => { setTool('brush'); setShowBrushMenu(!showBrushMenu); }} style={{ padding: 8, border: 'none', background: tool === 'brush' ? 'var(--accent-blue)' : 'transparent', cursor: 'pointer', borderRadius: '4px' }}><Brush size={20} color="var(--primary-brown)"/></button>
              {showBrushMenu && (
                <div style={{ position: 'absolute', left: '50px', top: '0', backgroundColor: 'white', border: '2px solid var(--border-color)', borderRadius: '8px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px', boxShadow: '3px 3px 0px var(--primary-brown)', zIndex: 10, minWidth: '130px' }}>
                  <label style={{ fontSize: '11px', fontWeight: 'bold' }}>Color</label>
                  <input type="color" value={color} onChange={e => setColor(e.target.value)} style={{ width: '100%', height: '25px', border: 'none', cursor: 'pointer' }} />
                  <label style={{ fontSize: '11px', fontWeight: 'bold' }}>Size: {brushSize}px</label>
                  <input type="range" min="1" max="30" value={brushSize} onChange={e => setBrushSize(Number(e.target.value))} style={{ width: '100%' }} />
                </div>
              )}
            </div>
          </div>
        )}

        {/* STYLE WIDGET */}
        {showToolbar && (
          <div style={{ backgroundColor: 'white', padding: '10px', borderRadius: '8px', border: '2px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '10px', boxShadow: '3px 3px 0px var(--primary-brown)', height: 'fit-content' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: 'bold' }}>Color:</span>
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} style={{ width: '25px', height: '25px', border: 'none', cursor: 'pointer' }} />
            </div>
            {(tool === 'draw' || tool === 'brush') && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 'bold' }}>Size:</span>
                <input type="range" min="1" max="20" value={tool === 'brush' ? brushSize : strokeWidth} onChange={(e) => tool === 'brush' ? setBrushSize(Number(e.target.value)) : setStrokeWidth(Number(e.target.value))} style={{width: '60px'}} />
              </div>
            )}
            <div style={{ position: 'relative' }}>
              <button onClick={() => setShowFontMenu(!showFontMenu)} style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '4px', border: '1px solid #ccc', borderRadius: '4px', fontSize: '12px', cursor: 'pointer', background: 'transparent' }}><Type size={14} /> Font</button>
              {showFontMenu && (
                <div style={{ position: 'absolute', top: '25px', left: 0, backgroundColor: 'white', border: '1px solid #ccc', borderRadius: '4px', display: 'flex', flexDirection: 'column', zIndex: 20 }}>
                  {['normal', 'italic', 'bold', 'bold italic'].map(f => (
                    <button key={f} onClick={() => { setFontStyle(f); setShowFontMenu(false); }} style={{ padding: '5px 10px', textAlign: 'left', border: 'none', background: 'transparent', cursor: 'pointer', fontStyle: f.includes('italic') ? 'italic' : 'normal', fontWeight: f.includes('bold') ? 'bold' : 'normal', fontSize: '12px' }}>{f}</button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* --- CANVAS --- */}
      <div className={gridType} style={{ width: '100%', height: '100%', paddingTop: '60px', backgroundColor: 'var(--bg-color)', position: 'absolute', top: 0, left: 0 }}>
        <Stage width={window.innerWidth} height={window.innerHeight} onMouseDown={handleMouseDown} onMouseMove={handleMouseMove} onMouseUp={handleMouseUp}>
          <Layer>
            {/* Local draw/brush preview */}
            {localLine.length > 0 && <Line points={localLine} stroke={color} strokeWidth={tool === 'brush' ? brushSize : strokeWidth} tension={0.5} lineCap="round" lineJoin="round" />}

            {/* Temp Shape Preview */}
            {tempShape && (
              <>
                {tempShape.type === 'box' && <Rect x={tempShape.x} y={tempShape.y} width={tempShape.w} height={tempShape.h} stroke="var(--accent-blue)" strokeWidth={2} dash={[5, 5]} />}
                {tempShape.type === 'circle' && <Circle x={tempShape.x + tempShape.w / 2} y={tempShape.y + tempShape.h / 2} radius={Math.min(tempShape.w, tempShape.h) / 2} stroke="var(--accent-blue)" strokeWidth={2} dash={[5, 5]} />}
                {tempShape.type === 'triangle' && <RegularPolygon x={tempShape.x + tempShape.w / 2} y={tempShape.y + tempShape.h / 2} sides={3} radius={Math.min(tempShape.w, tempShape.h) / 2} stroke="var(--accent-blue)" strokeWidth={2} dash={[5, 5]} />}
                {tempShape.type === 'star' && <Star x={tempShape.x + tempShape.w / 2} y={tempShape.y + tempShape.h / 2} numPoints={5} innerRadius={Math.min(tempShape.w, tempShape.h) / 4} outerRadius={Math.min(tempShape.w, tempShape.h) / 2} stroke="var(--accent-blue)" strokeWidth={2} dash={[5, 5]} />}
              </>
            )}

            {/* Committed objects */}
            {objects.map((obj) => {
              const isSelected = selectedId === obj.id;
              if (obj.type === 'draw') return <Line key={obj.id} points={obj.points} stroke={obj.color} strokeWidth={obj.strokeWidth} tension={0.5} lineCap="round" lineJoin="round" />
              
              const commonProps = { 
                id: obj.id, key: obj.id, x: obj.x, y: obj.y, fill: obj.color, draggable: true, 
                stroke: isSelected ? 'var(--accent-blue)' : 'var(--border-color)', strokeWidth: isSelected ? 4 : 2, 
                onClick: (e: KonvaEventObject<MouseEvent>) => { e.cancelBubble = true; setSelectedId(obj.id) }, 
                onDblClick: () => { setEditingId(obj.id); setTextValue(obj.text || '') }, 
                onDragEnd: (e: KonvaEventObject<DragEvent>) => { moveObject(obj.id, e.target.x(), e.target.y()) }, 
                shadowColor: 'var(--border-color)', shadowBlur: 0, shadowOffset: { x: 4, y: 4 } 
              }

              let shapeEl = null;
              if (obj.type === 'note' || obj.type === 'box') shapeEl = <Rect {...commonProps} width={obj.w} height={obj.h} cornerRadius={4} />;
              if (obj.type === 'circle') shapeEl = <Circle {...commonProps} x={obj.x + obj.w/2} y={obj.y + obj.h/2} radius={Math.min(obj.w, obj.h) / 2} offsetX={0} offsetY={0} />; 
              if (obj.type === 'triangle') shapeEl = <RegularPolygon {...commonProps} x={obj.x + obj.w/2} y={obj.y + obj.h/2} sides={3} radius={Math.min(obj.w, obj.h) / 2} offsetX={0} offsetY={0} />;
              if (obj.type === 'star') shapeEl = <Star {...commonProps} x={obj.x + obj.w/2} y={obj.y + obj.h/2} numPoints={5} innerRadius={Math.min(obj.w, obj.h) / 4} outerRadius={Math.min(obj.w, obj.h) / 2} offsetX={0} offsetY={0} />;
              
              return (
                <Fragment key={obj.id}>
                  {shapeEl}
                  {obj.text && (
                    <Text 
                      x={obj.x + 15} 
                      y={obj.y + 15} 
                      width={Math.max(10, obj.w - 30)} 
                      height={Math.max(10, obj.h - 30)} 
                      text={obj.text} 
                      fontSize={18} 
                      fontFamily="DM Sans" 
                      fontStyle={obj.fontStyle || 'normal'} 
                      fill="var(--text-dark)" 
                      listening={false} 
                      align="center"
                      verticalAlign="middle"
                    />
                  )}
                </Fragment>
              )
            })}
            
            {/* REMOTE CURSORS */}
            {remoteUsers.map((u) => {
              if (!u.cursor) return null;
              return (
                <Fragment key={u.id}>
                  <Line points={[u.cursor.x, u.cursor.y, u.cursor.x + 10, u.cursor.y + 20, u.cursor.x + 15, u.cursor.y + 15]} closed fill={u.color} opacity={0.9} />
                  <Text x={u.cursor.x + 15} y={u.cursor.y + 22} text={u.user?.name || 'User'} fontSize={11} fontFamily="DM Sans" fill="white" padding={4} background={u.color} cornerRadius={4} />
                </Fragment>
              )
            })}
          </Layer>
        </Stage>
      </div>

      {editingId && editingObj && (
        <textarea
          autoFocus
          value={textValue}
          onChange={(e) => setTextValue(e.target.value)}
          onBlur={handleSaveText}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              handleSaveText()
            }
          }}
          style={{
            position: 'absolute',
            top: editingObj.y + 60,
            left: editingObj.x,
            width: editingObj.w,
            height: editingObj.h,
            padding: '12px',
            fontSize: '18px',
            fontFamily: 'DM Sans',
            backgroundColor: editingObj.color,
            color: 'var(--text-dark)',
            border: '2px solid var(--primary-brown)',
            resize: 'none',
            zIndex: 80
          }}
        />
      )}

      {/* --- MODALS --- */}
      
      {showRoomModal && (
        <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 100, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ backgroundColor: 'var(--bg-color)', padding: '30px', borderRadius: '12px', border: '2px solid var(--primary-brown)', boxShadow: '6px 6px 0px var(--primary-brown)', width: '450px', position: 'relative' }}>
            <button onClick={() => setShowRoomModal(false)} style={{ position: 'absolute', top: '15px', right: '15px', border: 'none', background: 'transparent', cursor: 'pointer' }}><X size={24} color="var(--primary-brown)"/></button>
            <h2 style={{ marginTop: 0, fontFamily: "'Playfair Display', serif", fontStyle: 'italic', color: 'var(--primary-brown)', textAlign: 'center' }}>Room</h2>
            
            <div style={{ display: 'flex', gap: '20px' }}>
              <div style={{ flex: 1, borderRight: '2px solid var(--border-color)', paddingRight: '20px' }}>
                <h3 style={{ fontSize: '16px', marginBottom: '10px' }}>Create Room</h3>
                <form onSubmit={createRoom} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <input name="roomName" type="text" placeholder="Room Name" required style={{ padding: '10px', borderRadius: '5px', border: '1px solid #ccc' }} />
                  <button type="submit" style={{ padding: '10px', background: 'var(--primary-brown)', color: 'white', borderRadius: '5px', border: 'none', cursor: 'pointer', fontWeight: 'bold' }}>Generate Code & Create</button>
                </form>
              </div>
              <div style={{ flex: 1 }}>
                <h3 style={{ fontSize: '16px', marginBottom: '10px' }}>Join Room</h3>
                <form onSubmit={joinRoom} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <input name="joinName" type="text" placeholder="Room Name" required style={{ padding: '10px', borderRadius: '5px', border: '1px solid #ccc' }} />
                  <input name="joinCode" type="text" placeholder="Unique Code" required style={{ padding: '10px', borderRadius: '5px', border: '1px solid #ccc' }} />
                  <button type="submit" style={{ padding: '10px', background: 'var(--accent-blue)', color: 'var(--primary-brown)', border: '2px solid var(--primary-brown)', borderRadius: '5px', cursor: 'pointer', fontWeight: 'bold' }}>Join Room</button>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      {showLoginModal && (
        <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 100, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ backgroundColor: 'var(--bg-color)', padding: '30px', borderRadius: '12px', border: '2px solid var(--primary-brown)', boxShadow: '6px 6px 0px var(--primary-brown)', width: '350px', position: 'relative' }}>
            <button onClick={() => setShowLoginModal(false)} style={{ position: 'absolute', top: '15px', right: '15px', border: 'none', background: 'transparent', cursor: 'pointer' }}><X size={24} color="var(--primary-brown)"/></button>
            <h2 style={{ marginTop: 0, fontFamily: "'Playfair Display', serif", fontStyle: 'italic', color: 'var(--primary-brown)' }}>Join the Board</h2>
            <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 'bold' }}>Name</label>
                <input name="name" type="text" required placeholder="Your Name" defaultValue={user?.name || ''} style={{ width: '100%', padding: '10px', marginTop: '5px', borderRadius: '5px', border: '1px solid #ccc' }} />
              </div>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 'bold' }}>Email</label>
                <input name="email" type="email" required placeholder="you@email.com" defaultValue={user?.email || ''} style={{ width: '100%', padding: '10px', marginTop: '5px', borderRadius: '5px', border: '1px solid #ccc' }} />
              </div>
              <button type="submit" style={{ padding: '12px', background: 'var(--primary-brown)', color: 'white', borderRadius: '5px', border: 'none', cursor: 'pointer', fontWeight: 'bold', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
                <LogIn size={18} /> {user ? 'Update Profile' : 'Sign In / Sign Up'}
              </button>
            </form>
          </div>
        </div>
      )}

      {showFilesModal && (
        <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 100, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ backgroundColor: 'var(--bg-color)', padding: '30px', borderRadius: '12px', border: '2px solid var(--primary-brown)', boxShadow: '6px 6px 0px var(--primary-brown)', width: '400px', position: 'relative' }}>
            <button onClick={() => setShowFilesModal(false)} style={{ position: 'absolute', top: '15px', right: '15px', border: 'none', background: 'transparent', cursor: 'pointer' }}>
              <X size={24} color="var(--primary-brown)" />
            </button>
            <h2 style={{ marginTop: 0, fontFamily: "'Playfair Display', serif", fontStyle: 'italic', color: 'var(--primary-brown)' }}>Saved Files</h2>
            <form onSubmit={saveFile} style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
              <input
                type="text"
                value={newFileName}
                onChange={(e) => setNewFileName(e.target.value)}
                placeholder="File name"
                aria-label="File name"
                style={{ flex: 1, minWidth: 0, padding: '10px', borderRadius: '5px', border: '1px solid #ccc' }}
              />
              <button type="submit" style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '10px', background: 'var(--primary-brown)', color: 'white', borderRadius: '5px', border: 'none', cursor: 'pointer', fontWeight: 'bold' }}>
                <Save size={16} /> Save
              </button>
            </form>
            {savedFiles.length > 0 ? (
              <ul style={{ margin: 0, paddingLeft: '20px' }}>
                {savedFiles.map((file, index) => <li key={`${file}-${index}`}>{file}</li>)}
              </ul>
            ) : (
              <p style={{ marginBottom: 0 }}>No saved files yet.</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}