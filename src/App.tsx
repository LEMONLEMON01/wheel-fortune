import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'

function escapeXml(s: string) {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function randomInt(min: number, maxInclusive: number) {
  const lo = Math.ceil(min)
  const hi = Math.floor(maxInclusive)
  return Math.floor(Math.random() * (hi - lo + 1)) + lo
}

type PrizeTypeId =
  | 'sticker-1'
  | 'sticker-2'
  | 'sticker-3'
  | 'sticker-4'
  | 'sticker-5'
  | 'postcard-1'
  | 'postcard-2'
  | 'postcard-3'
  | 'postcard-4'
  | 'postcard-5'
  | 'special'

type PrizeType = {
  id: PrizeTypeId
  label: string
  color: string
  imageBg: { a: string; b: string }
}

type SpinResult = {
  prizeId: PrizeTypeId
  at: number
}

type StorageShape = {
  pool: PrizeTypeId[]
  history: SpinResult[]
}

const STORAGE_KEY = 'gamble.wheel.v1'
const TOTAL_SPINS = 100

const PRIZES: PrizeType[] = [
  { id: 'sticker-1', label: 'Наклейка 1', color: '#fb90bd', imageBg: { a: '#7c3aed', b: '#06b6d4' } },
  { id: 'sticker-2', label: 'Наклейка 2', color: '#93cefe', imageBg: { a: '#2563eb', b: '#22c55e' } },
  { id: 'sticker-3', label: 'Наклейка 3', color: '#ffdaa1', imageBg: { a: '#06b6d4', b: '#a78bfa' } },
  { id: 'sticker-4', label: 'Наклейка 4', color: '#eeacff', imageBg: { a: '#f97316', b: '#f43f5e' } },
  { id: 'sticker-5', label: 'Наклейка 5', color: '#b9aeff', imageBg: { a: '#22c55e', b: '#06b6d4' } },
  { id: 'postcard-1', label: 'Открытка 1', color: '#ffd79a', imageBg: { a: '#e11d48', b: '#f97316' } },
  { id: 'postcard-2', label: 'Открытка 2', color: '#c4ffb0', imageBg: { a: '#f59e0b', b: '#7c3aed' } },
  { id: 'postcard-3', label: 'Открытка 3', color: '#aad3ff', imageBg: { a: '#14b8a6', b: '#2563eb' } },
  { id: 'postcard-4', label: 'Открытка 4', color: '#ffa4cb', imageBg: { a: '#8b5cf6', b: '#22c55e' } },
  { id: 'postcard-5', label: 'Открытка 5', color: '#a0ffdf', imageBg: { a: '#0ea5e9', b: '#a3e635' } },
  { id: 'special', label: 'Специальный приз', color: '#fd3590', imageBg: { a: '#111827', b: '#7c3aed' } },
]

const PRIZE_BY_ID = new Map(PRIZES.map((p) => [p.id, p]))

function safeParseJson<T>(value: string | null): T | null {
  if (!value) return null
  try {
    return JSON.parse(value) as T
  } catch {
    return null
  }
}

function createDefaultPool(): PrizeTypeId[] {
  const ids = PRIZES.filter((p) => p.id !== 'special').map((p) => p.id)
  const base = Math.floor((TOTAL_SPINS - 1) / ids.length) // 99 / 10 = 9
  const remainder = (TOTAL_SPINS - 1) - base * ids.length // 9

  const pool: PrizeTypeId[] = []
  ids.forEach((id, idx) => {
    const count = base + (idx < remainder ? 1 : 0) // 10 первых 9 типов получат +1
    for (let i = 0; i < count; i++) pool.push(id)
  })

  pool.push('special')
  // перемешаем для более “честного” распределения во времени
  for (let i = pool.length - 1; i > 0; i--) {
    const j = randomInt(0, i)
    const tmp = pool[i]!
    pool[i] = pool[j]!
    pool[j] = tmp
  }

  return pool
}

function makePrizeImageDataUrl(prize: PrizeType) {
  const text = '#ffffff'
  const sub = 'rgba(255,255,255,0.8)'
  const a = prize.imageBg.a
  const b = prize.imageBg.b

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${a}"/>
      <stop offset="1" stop-color="${b}"/>
    </linearGradient>
    <radialGradient id="r" cx="0.8" cy="0.2" r="0.8">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.28"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
    <filter id="shadow" x="-50%" y="-50%" width="200%" height="200%">
      <feDropShadow dx="0" dy="22" stdDeviation="22" flood-color="#000000" flood-opacity="0.25"/>
    </filter>
  </defs>
  <rect width="1600" height="900" fill="url(#g)"/>
  <rect width="1600" height="900" fill="url(#r)"/>
  <g filter="url(#shadow)">
    <rect x="150" y="170" width="1300" height="560" rx="36" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.22)"/>
  </g>
  <text x="220" y="300" fill="${sub}" font-family="system-ui, Segoe UI, Roboto, Arial" font-size="38" font-weight="700">
    Ваш приз
  </text>
  <text x="220" y="430" fill="${text}" font-family="system-ui, Segoe UI, Roboto, Arial" font-size="96" font-weight="900">
    ${escapeXml(prize.label)}
  </text>
  <text x="220" y="520" fill="${sub}" font-family="system-ui, Segoe UI, Roboto, Arial" font-size="30" font-weight="600">
    Минус 1 попытка этого типа
  </text>
</svg>`

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

function countsFromPool(pool: PrizeTypeId[]) {
  const counts = new Map<PrizeTypeId, number>()
  for (const id of pool) counts.set(id, (counts.get(id) ?? 0) + 1)
  return counts
}

function normalizeAngle(deg: number) {
  const v = deg % 360
  return v < 0 ? v + 360 : v
}

function polarToCartesian(cx: number, cy: number, r: number, angleFromTopDeg: number) {
  // angleFromTopDeg: 0 = вверх, 90 = вправо, 180 = вниз, 270 = влево
  const a = ((angleFromTopDeg - 90) * Math.PI) / 180
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, startAngle)
  const end = polarToCartesian(cx, cy, r, endAngle)
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1'
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y} Z`
}

function App() {
  const [pool, setPool] = useState<PrizeTypeId[]>(() => {
    const saved = safeParseJson<StorageShape>(localStorage.getItem(STORAGE_KEY))
    return saved?.pool?.length ? saved.pool : createDefaultPool()
  })

  const [history, setHistory] = useState<SpinResult[]>(() => {
    const saved = safeParseJson<StorageShape>(localStorage.getItem(STORAGE_KEY))
    return Array.isArray(saved?.history) ? saved!.history : []
  })

  const [isSpinning, setIsSpinning] = useState(false)
  const [rotationDeg, setRotationDeg] = useState(0)
  const [transitionMs, setTransitionMs] = useState(0)
  const [winnerId, setWinnerId] = useState<PrizeTypeId | null>(null)

  const pendingWinnerIdRef = useRef<PrizeTypeId | null>(null)
  const pendingWinnerIndexRef = useRef<number | null>(null)

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        pool,
        history,
      }),
    )
  }, [pool, history])

  const canSpin = pool.length > 0 && !isSpinning

  const counts = useMemo(() => countsFromPool(pool), [pool])

  const remainingCountLabel = useMemo(() => {
    const n = pool.length
    if (n === 0) return 'Прокрутки закончились'
    return `Осталось прокруток: ${n}`
  }, [pool.length])

  const segments = useMemo(() => {
    const total = pool.length
    if (total <= 0) return []

    const ordered: { prize: PrizeType; count: number }[] = PRIZES.map((p) => ({
      prize: p,
      count: counts.get(p.id) ?? 0,
    })).filter((x) => x.count > 0)

    let start = 0
    const segs = ordered.map((x) => {
      const sweep = (x.count / total) * 360
      const seg = {
        prize: x.prize,
        count: x.count,
        startAngle: start,
        endAngle: start + sweep,
        midAngle: start + sweep / 2,
      }
      start += sweep
      return seg
    })
    return segs
  }, [pool.length, counts])

  function closeWinner() {
    setWinnerId(null)
  }

  function resetAll() {
    setPool(createDefaultPool())
    setHistory([])
    setWinnerId(null)
    pendingWinnerIdRef.current = null
    pendingWinnerIndexRef.current = null
    setIsSpinning(false)
    setTransitionMs(0)
    setRotationDeg(0)
  }

  function spin() {
    if (!canSpin) return

    const pickIndex = randomInt(0, pool.length - 1)
    const prizeId = pool[pickIndex]!
    const seg = segments.find((s) => s.prize.id === prizeId)
    if (!seg) return

    setIsSpinning(true)
    pendingWinnerIdRef.current = prizeId
    pendingWinnerIndexRef.current = pickIndex

    const extraTurns = randomInt(5, 8) * 360
    // сегменты рассчитаны от 0 (верх) по часовой. Чтобы midAngle пришёл к указателю (0),
    // нужно повернуть колесо на -midAngle (с учётом текущего остатка)
    const targetDelta = (360 - normalizeAngle(seg.midAngle)) % 360

    const nextRotation = rotationDeg + extraTurns + targetDelta

    setTransitionMs(0)
    // легкий “подскок” перед стартом
    setRotationDeg(rotationDeg + 1)
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setTransitionMs(randomInt(6600, 7600))
        setRotationDeg(nextRotation)
      })
    })
  }

  function onWheelTransitionEnd() {
    if (!isSpinning) return
    const prizeId = pendingWinnerIdRef.current
    const pickIndex = pendingWinnerIndexRef.current
    if (!prizeId || pickIndex == null) {
      setIsSpinning(false)
      return
    }

    pendingWinnerIdRef.current = null
    pendingWinnerIndexRef.current = null
    setIsSpinning(false)
    setWinnerId(prizeId)

    setHistory((prev) => [{ prizeId, at: Date.now() }, ...prev])
    setPool((prev) => {
      const next = prev.slice()
      next.splice(pickIndex, 1)
      return next
    })
  }

  const winner = winnerId ? PRIZE_BY_ID.get(winnerId) ?? null : null

  return (
    <div className={`app ${isSpinning ? 'isSpinning' : ''}`}>

      <main className="layout">
        <section className="wheelStage">
          <div className="wheelWrap">
            <div className="wheelPointer" aria-hidden="true" />
            <div className={`wheelScale ${isSpinning ? 'spinning' : ''}`}>
              <div
                className="wheel"
                style={{
                  transform: `rotate(${rotationDeg}deg)`,
                  transitionDuration: `${transitionMs}ms`,
                }}
                onTransitionEnd={onWheelTransitionEnd}
              >
                <svg viewBox="0 0 200 200" className="wheelSvg" aria-label="Барабан призов">
                  {segments.map((s) => {
                    const d = describeArc(100, 100, 94, s.startAngle, s.endAngle)
                    return (
                      <path
                        key={s.prize.id}
                        d={d}
                        fill={colorMix(s.prize.color, '#ffffff', 0.2)}
                        stroke="none"
                      />
                    )
                  })}
                  <circle
                    cx="100"
                    cy="100"
                    r="40"
                    fill="rgba(255,255,255,0.92)"
                    stroke="rgba(14, 30, 64, 0.14)"
                  />
                  <text
                    x="100"
                    y="96"
                    textAnchor="middle"
                    fontSize="10"
                    fill="#ff65ab"
                    fontFamily="'Comic Sans MS', 'Trebuchet MS', 'Segoe UI', sans-serif"
                    fontWeight="800"
                  >
                    КРУТИТЬ
                  </text>
                  <text
                    x="100"
                    y="112"
                    textAnchor="middle"
                    fontSize="8"
                    fill="#ff65ab"
                    fontFamily="'Comic Sans MS', 'Trebuchet MS', 'Segoe UI', sans-serif"
                    fontWeight="650"
                  >
                    {pool.length}/100
                  </text>
                </svg>
              </div>
            </div>
          </div>
          <button className="btn primary spinMainBtn" onClick={spin} disabled={!canSpin}>
            {isSpinning ? 'Крутим…' : 'Крутить'}
          </button>
        </section>

        <section className="panel right belowPanel">
          <header className="topbar sideBar">
            <div className="brand">
              <div className="dot" aria-hidden="true" />
              <div className="brandText">
                <div className="title">Розыгрыш</div>
                <div className="subtitle">{remainingCountLabel}</div>
              </div>
            </div>
            <div className="actions">
              <button className="btn secondary" onClick={resetAll} disabled={isSpinning}>
                Сбросить
              </button>
            </div>
          </header>

          <div className="hint">
            Нажмите <b>«Крутить»</b>, чтобы выбрать приз. Всего <b>100</b> прокруток; после остановки шанс этого типа уменьшается на 1.
          </div>

          <div className="panelHeader">
            <div className="panelTitle">История</div>
            <div className="panelMeta">{history.length ? `Выпало: ${history.length}` : 'Пока пусто'}</div>
          </div>

          <div className="history">
            {history.length === 0 ? (
              <div className="empty">
                После первого вращения здесь появится список выпавших призов.
              </div>
            ) : (
              history.slice(0, 30).map((h) => (
                <div className="historyRow" key={`${h.prizeId}-${h.at}`}>
                  <div className="historyLeft">
                    <div className="historyBadge">{h.prizeId === 'special' ? '★' : h.prizeId.split('-')[1]}</div>
                    <div className="historyLabel">{PRIZE_BY_ID.get(h.prizeId)?.label ?? h.prizeId}</div>
                  </div>
                  <div className="historyTime">
                    {new Date(h.at).toLocaleTimeString()}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="counts">
            {PRIZES.map((p) => {
              const c = counts.get(p.id) ?? 0
              return (
                <div className="countRow" key={p.id}>
                  <div className="countLeft">
                    <span className="swatch" style={{ background: p.color }} aria-hidden="true" />
                    <span className="countLabel">{p.label}</span>
                  </div>
                  <span className="countVal">{c}</span>
                </div>
              )
            })}
          </div>
        </section>
      </main>

      {winner && (
        <div className="modalOverlay" role="dialog" aria-modal="true">
          <div className="modal">
            <div className="modalTop">
              <div className="modalTitle">Выпал приз</div>
              <button className="iconBtn" onClick={closeWinner} aria-label="Закрыть">
                ✕
              </button>
            </div>
            <div className="modalBody">
              <img className="prizeImg" src={makePrizeImageDataUrl(winner)} alt={winner.label} />
              <div className="prizeText">
                <div className="prizeName">{winner.label}</div>
                <div className="prizeSub">Можно крутить дальше. Всего осталось: {pool.length}.</div>
              </div>
            </div>
            <div className="modalActions">
              <button className="btn secondary" onClick={closeWinner}>
                Закрыть
              </button>
              <button className="btn primary" onClick={() => { closeWinner(); spin() }} disabled={!canSpin}>
                Крутить ещё
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App

function colorMix(hex: string, hex2: string, t: number) {
  const a = parseHex(hex)
  const b = parseHex(hex2)
  const mix = {
    r: Math.round(a.r + (b.r - a.r) * t),
    g: Math.round(a.g + (b.g - a.g) * t),
    b: Math.round(a.b + (b.b - a.b) * t),
  }
  return `rgb(${mix.r} ${mix.g} ${mix.b})`
}

function parseHex(hex: string) {
  const h = hex.replace('#', '').trim()
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const n = Number.parseInt(full, 16)
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  }
}
