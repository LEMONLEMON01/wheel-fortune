import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'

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
  | 'sticker-6'
  | 'sticker-7'
  | 'sticker-8'
  | 'postcard-1'
  | 'postcard-2'
  | 'postcard-3'
  | 'postcard-4'
  | 'postcard-5'
  | 'postcard-6'
  | 'postcard-7'
  | 'postcard-8'

type PrizeType = {
  id: PrizeTypeId
  label: string
  /** Картинка товара из `public/` для сегмента колеса и модалки */
  wheelImage: string
}

type SpinResult = {
  prizeId: PrizeTypeId
  at: number
}

type StorageShape = {
  pool: PrizeTypeId[]
  history: SpinResult[]
  countsConfig?: Partial<Record<PrizeTypeId, number>>
}

const STORAGE_KEY = 'gamble.wheel.v4'
const RESULT_SOUND_SRC = '/sound-1.mp3'
const SPIN_SOUND_SRC = '/sound-2.mp3'

const PRIZES: PrizeType[] = [
  {
    id: 'sticker-1',
    label: 'Наклейка Чиикава',
    wheelImage: '/chiikawa-food-badge.png',
  },
  {
    id: 'sticker-2',
    label: 'Наклейка Хачиваре',
    wheelImage: '/hachiware-food-badge.png',
  },
  {
    id: 'sticker-3',
    label: 'Наклейка Момонга',
    wheelImage: '/momonga-food-badge.png',
  },
  {
    id: 'sticker-4',
    label: 'Наклейка Усаги',
    wheelImage: '/usagi-food-badge.png',
  },
  {
    id: 'sticker-5',
    label: 'Наклейка Чиикава',
    wheelImage: '/chiikawa-dress-badge.png',
  },
  {
    id: 'sticker-6',
    label: 'Наклейка Хачиваре',
    wheelImage: '/hachiware-dress-badge.png',
  },
  {
    id: 'sticker-7',
    label: 'Наклейка Момонга',
    wheelImage: '/momonga-dress-badge.png',
  },
  {
    id: 'sticker-8',
    label: 'Наклейка Усаги',
    wheelImage: '/usagi-dress-badge.png',
  },
  {
    id: 'postcard-1',
    label: 'Открытка Чиикава',
    wheelImage: '/chiikawa-dress-illustration.png',
  },
  {
    id: 'postcard-2',
    label: 'Открытка Хачиваре',
    wheelImage: '/hachiware-dress-illustration.png',
  },
  {
    id: 'postcard-3',
    label: 'Открытка Момонга',
    wheelImage: '/momonga-dress-illustration.png',
  },
  {
    id: 'postcard-4',
    label: 'Открытка Усаги',
    wheelImage: '/usagi-dress-illustration.png',
  },
  {
    id: 'postcard-5',
    label: 'Открытка Чиикава',
    wheelImage: '/chiikawa-food-ill.png',
  },
  {
    id: 'postcard-6',
    label: 'Открытка Хачиваре',
    wheelImage: '/hachiware-food-ill.png',
  },
  {
    id: 'postcard-7',
    label: 'Открытка Момонга',
    wheelImage: '/momonga-food-ill.png',
  },
  {
    id: 'postcard-8',
    label: 'Открытка Усаги',
    wheelImage: '/usagi-food-ill.png',
  },
]

const PRIZE_BY_ID = new Map(PRIZES.map((p) => [p.id, p]))
const VALID_PRIZE_IDS = new Set<PrizeTypeId>(PRIZES.map((p) => p.id))

function countForPrizeId(id: PrizeTypeId): number {
  if (id.startsWith('sticker-')) {
    const n = Number(id.slice('sticker-'.length))
    if (n >= 1 && n <= 4) return 15
    if (n >= 5 && n <= 8) return 18
  }
  if (id.startsWith('postcard-')) return 3
  return 0
}

function getDefaultCounts(): Record<PrizeTypeId, number> {
  const o = {} as Record<PrizeTypeId, number>
  for (const p of PRIZES) {
    o[p.id] = countForPrizeId(p.id)
  }
  return o
}

function mergeCountsConfig(
  saved: Partial<Record<PrizeTypeId, number>> | undefined,
): Record<PrizeTypeId, number> {
  const def = getDefaultCounts()
  if (!saved) return def
  const next = { ...def }
  for (const p of PRIZES) {
    const v = saved[p.id]
    if (v !== undefined && Number.isFinite(Number(v))) {
      next[p.id] = Math.max(0, Math.floor(Number(v)))
    }
  }
  return next
}

function buildPoolFromCounts(counts: Record<PrizeTypeId, number>): PrizeTypeId[] {
  const pool: PrizeTypeId[] = []
  for (const p of PRIZES) {
    const n = Math.max(0, Math.floor(Number(counts[p.id] ?? 0)))
    for (let i = 0; i < n; i++) pool.push(p.id)
  }

  for (let i = pool.length - 1; i > 0; i--) {
    const j = randomInt(0, i)
    const tmp = pool[i]!
    pool[i] = pool[j]!
    pool[j] = tmp
  }

  return pool
}

function safeParseJson<T>(value: string | null): T | null {
  if (!value) return null
  try {
    return JSON.parse(value) as T
  } catch {
    return null
  }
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
  const [countsConfig, setCountsConfig] = useState<Record<PrizeTypeId, number>>(() => {
    const saved = safeParseJson<StorageShape>(localStorage.getItem(STORAGE_KEY))
    return mergeCountsConfig(saved?.countsConfig)
  })

  const [pool, setPool] = useState<PrizeTypeId[]>(() => {
    const saved = safeParseJson<StorageShape>(localStorage.getItem(STORAGE_KEY))
    const cleaned = saved?.pool?.filter((id) => VALID_PRIZE_IDS.has(id)) ?? []
    if (cleaned.length) return cleaned
    const counts = mergeCountsConfig(saved?.countsConfig)
    return buildPoolFromCounts(counts)
  })

  const [history, setHistory] = useState<SpinResult[]>(() => {
    const saved = safeParseJson<StorageShape>(localStorage.getItem(STORAGE_KEY))
    if (!Array.isArray(saved?.history)) return []
    return saved.history.filter((h) => VALID_PRIZE_IDS.has(h.prizeId))
  })

  const [isSpinning, setIsSpinning] = useState(false)
  const [rotationDeg, setRotationDeg] = useState(0)
  const [transitionMs, setTransitionMs] = useState(0)
  const [winnerId, setWinnerId] = useState<PrizeTypeId | null>(null)

  const pendingWinnerIdRef = useRef<PrizeTypeId | null>(null)
  const pendingWinnerIndexRef = useRef<number | null>(null)
  const resultSoundRef = useRef<HTMLAudioElement | null>(null)
  const spinSoundRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        pool,
        history,
        countsConfig,
      }),
    )
  }, [pool, history, countsConfig])

  const canSpin = pool.length > 0 && !isSpinning

  const counts = useMemo(() => countsFromPool(pool), [pool])

  const sessionTotal = pool.length + history.length

  const remainingCountLabel = useMemo(() => {
    const n = pool.length
    if (n === 0) return 'Прокрутки закончились'
    return `Осталось прокруток: ${n}`
  }, [pool.length])

  const countsSum = useMemo(
    () => PRIZES.reduce((s, p) => s + Math.max(0, Math.floor(countsConfig[p.id] ?? 0)), 0),
    [countsConfig],
  )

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

  function stopSpinSound() {
    try {
      const a = spinSoundRef.current
      if (a) {
        a.pause()
        a.currentTime = 0
      }
    } catch {
      /* ignore */
    }
  }

  function playSpinSound() {
    try {
      if (!spinSoundRef.current) {
        spinSoundRef.current = new Audio(SPIN_SOUND_SRC)
        spinSoundRef.current.loop = true
      }
      spinSoundRef.current.currentTime = 0
      void spinSoundRef.current.play()
    } catch {
      /* ignore */
    }
  }

  function startRoundFromConfig() {
    stopSpinSound()
    setPool(buildPoolFromCounts(countsConfig))
    setHistory([])
    setWinnerId(null)
    pendingWinnerIdRef.current = null
    pendingWinnerIndexRef.current = null
    setIsSpinning(false)
    setTransitionMs(0)
    setRotationDeg(0)
  }

  function resetAll() {
    startRoundFromConfig()
  }

  function spin() {
    if (!canSpin) return

    const pickIndex = randomInt(0, pool.length - 1)
    const prizeId = pool[pickIndex]!
    const seg = segments.find((s) => s.prize.id === prizeId)
    if (!seg) return

    setIsSpinning(true)
    playSpinSound()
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
      stopSpinSound()
      setIsSpinning(false)
      return
    }

    stopSpinSound()
    pendingWinnerIdRef.current = null
    pendingWinnerIndexRef.current = null
    setIsSpinning(false)
    setWinnerId(prizeId)

    try {
      if (!resultSoundRef.current) {
        resultSoundRef.current = new Audio(RESULT_SOUND_SRC)
      }
      resultSoundRef.current.currentTime = 0
      void resultSoundRef.current.play()
    } catch {
      /* автовоспроизведение может быть заблокировано браузером */
    }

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
                  <defs>
                    {segments.map((s) => {
                      const d = describeArc(100, 100, 94, s.startAngle, s.endAngle)
                      return (
                        <clipPath key={s.prize.id} id={`wheel-clip-${s.prize.id}`}>
                          <path d={d} />
                        </clipPath>
                      )
                    })}
                  </defs>
                  {segments.map((s) => {
                    const clipId = `wheel-clip-${s.prize.id}`
                    return (
                      <g key={s.prize.id} clipPath={`url(#${clipId})`}>
                        <image
                          href={s.prize.wheelImage}
                          x={0}
                          y={0}
                          width={200}
                          height={200}
                          preserveAspectRatio="xMidYMid slice"
                        />
                      </g>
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
                    {pool.length}/{sessionTotal || countsSum}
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
            Нажмите <b>«Крутить»</b>, чтобы выбрать приз. В текущем раунде всего{' '}
            <b>{sessionTotal || countsSum}</b> прокруток; после остановки шанс этого типа уменьшается на 1.
          </div>

          <div className="inventoryPanel">
            <div className="inventoryHeader">
              <div className="inventoryTitle">Количество товаров</div>
              <div className="inventoryMeta">
                В настройках: <b>{countsSum}</b> шт.
              </div>
            </div>
            <p className="inventoryHint">
              Задайте число для каждого типа, затем нажмите «Начать розыгрыш» — пул и история обнулятся и
              начнётся новый раунд. «Сбросить» использует те же числа из таблицы.
            </p>
            <div className="inventoryActions">
              <button
                type="button"
                className="btn secondary"
                onClick={() => setCountsConfig(getDefaultCounts())}
              >
                Числа по умолчанию
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={startRoundFromConfig}
                disabled={isSpinning || countsSum === 0}
              >
                Начать розыгрыш
              </button>
            </div>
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
                    <div className="historyBadge">{formatPrizeBadge(h.prizeId)}</div>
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
                    <img className="swatchImg" src={p.wheelImage} alt="" aria-hidden="true" />
                    <span className="countLabel">{p.label}</span>
                  </div>
                  <div className="countRowRight">
                    <label className="countField">
                      <span className="countFieldLabel">в розыгрыше</span>
                      <input
                        className="countInput"
                        type="number"
                        min={0}
                        step={1}
                        value={countsConfig[p.id] ?? 0}
                        onChange={(e) => {
                          const v = Number(e.target.value)
                          setCountsConfig((prev) => ({
                            ...prev,
                            [p.id]: Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0,
                          }))
                        }}
                      />
                    </label>
                    <span className="countVal" title="Осталось в текущем раунде">
                      ост. {c}
                    </span>
                  </div>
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
              <img className="prizeImg" src={winner.wheelImage} alt={winner.label} />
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

function formatPrizeBadge(id: PrizeTypeId): string {
  if (id.startsWith('sticker-')) return `Н${id.slice('sticker-'.length)}`
  if (id.startsWith('postcard-')) return `О${id.slice('postcard-'.length)}`
  return id
}
