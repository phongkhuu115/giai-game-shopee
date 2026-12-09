import { useCallback, useEffect, useRef, useState } from 'react'
import { BoardGrid } from './components/BoardGrid'
import { PieceTray } from './components/PieceTray'
import { ResultSection } from './components/ResultSection'
import { UploadSection } from './components/UploadSection'
import {
  boardFromStrings,
  boardToMasks,
  emptyBoard,
  emptyPiece,
  normPiece,
  toGrid5,
} from './lib/board'
import { detectFromImage } from './lib/detect'
import { EXAMPLE } from './lib/example'
import type {
  Board,
  ChainValue,
  ColorMap,
  HelperMode,
  HelpersOn,
  PieceGrid,
  SolveOutput,
  SolveSnap,
} from './lib/types'
import { DEF_COLORS } from './lib/types'
import SolverWorker from './workers/solver.worker?worker'

function loadExample() {
  return {
    board: boardFromStrings(EXAMPLE.board),
    colors: { ...EXAMPLE.colors } as ColorMap,
    pieces: EXAMPLE.pieces.map(toGrid5),
    pcolors: [...EXAMPLE.pcolors],
    chain: 300 as ChainValue,
    score: EXAMPLE.score as number | null,
  }
}

export default function App() {
  const ex = loadExample()
  const [board, setBoard] = useState<Board>(ex.board)
  const [colors, setColors] = useState<ColorMap>(ex.colors)
  const [pieces, setPieces] = useState<PieceGrid[]>(ex.pieces)
  const [pcolors, setPcolors] = useState<string[]>(ex.pcolors)
  const [chain, setChain] = useState<ChainValue>(ex.chain)
  const [score, setScore] = useState<number | null>(ex.score)
  const [helpersOn, setHelpersOn] = useState<HelpersOn>({ H: true, B: true, X: true })
  const [thumbUrl, setThumbUrl] = useState<string | null>(null)
  const [status, setStatus] = useState<{ html: string; cls: '' | 'ok' | 'err' } | null>({
    html: 'Đang mở <b>ví dụ</b>. Thay bằng ảnh chụp màn hình của bạn.',
    cls: '',
  })
  const [loading, setLoading] = useState(false)
  const [snap, setSnap] = useState<SolveSnap | null>(null)
  const [out, setOut] = useState<SolveOutput | null>(null)
  const [pick, setPick] = useState<HelperMode | null>(null)
  const workerRef = useRef<Worker | null>(null)
  const bootRef = useRef(false)

  const runSolve = useCallback(
    (
      b = board,
      pcs = pieces,
      pc = pcolors,
      ch = chain,
      sc = score,
      help = helpersOn,
    ) => {
      const np = pcs.map(normPiece)
      if (!np.some(Boolean)) {
        setOut(null)
        setSnap(null)
        setStatus({ html: 'Chưa có khối nào trên khay.', cls: 'err' })
        return
      }
      const modes: HelperMode[] = (['N'] as HelperMode[]).concat(
        (['H', 'B', 'X'] as const).filter((h) => help[h]),
      )
      const job = {
        board: boardToMasks(b),
        pieces: np.map((p) => (p ? p.rows : null)),
        modes,
      }
      const nextSnap: SolveSnap = {
        board: b.map((r) => r.slice()),
        colors: { ...colors },
        np,
        pcolors: [...pc],
        chain: ch,
        score: sc,
      }
      setLoading(true)
      setPick(null)
      setSnap(nextSnap)
      setOut(null)

      if (!workerRef.current) {
        workerRef.current = new SolverWorker()
      }
      const w = workerRef.current
      w.onmessage = (e: MessageEvent<{ done?: SolveOutput }>) => {
        if (e.data.done) {
          setOut(e.data.done)
          setLoading(false)
        }
      }
      w.onerror = () => {
        setLoading(false)
        setStatus({ html: 'Lỗi solver worker.', cls: 'err' })
      }
      w.postMessage(job)
    },
    [board, pieces, pcolors, chain, score, helpersOn, colors],
  )

  useEffect(() => {
    if (bootRef.current) return
    bootRef.current = true
    runSolve()
  }, [runSolve])

  const onFile = useCallback(
    (file: File | Blob) => {
      const url = URL.createObjectURL(file)
      setThumbUrl(url)
      setStatus({ html: 'Đang đọc ảnh…', cls: '' })
      const img = new Image()
      img.onload = async () => {
        try {
          const d = await detectFromImage(img)
          setBoard(d.board)
          setColors(d.colors)
          setPieces(d.pieces)
          setPcolors(d.pcolors)
          setChain(d.chain)
          setScore(d.score)
          const nPieces = d.pieces.filter((g) => g.some((r) => r.some(Boolean))).length
          const chainLabel =
            d.chain === 300 ? 'tím (chuỗi 300)' : d.chain === 100 ? 'xanh (chuỗi 100)' : 'không màu'
          const scoreLabel =
            d.score != null
              ? ` Điểm: <b>${d.score.toLocaleString('vi-VN')}</b>.`
              : ' Không đọc được điểm — nhập tay ở thanh dưới.'
          setStatus({
            html: `Đã map ${nPieces} khối · chuỗi <b>${chainLabel}</b>.${scoreLabel}`,
            cls: 'ok',
          })
          runSolve(d.board, d.pieces, d.pcolors, d.chain, d.score, helpersOn)
        } catch {
          setStatus({
            html: 'Không thấy bàn cờ trong ảnh. Dùng screenshot trong app, hoặc sửa tay trên bàn.',
            cls: 'err',
          })
        }
      }
      img.onerror = () => setStatus({ html: 'Không mở được ảnh. Thử PNG/JPG.', cls: 'err' })
      img.src = url
    },
    [helpersOn, runSolve],
  )

  const clearAll = () => {
    setBoard(emptyBoard())
    setColors({})
    setPieces([0, 1, 2].map(() => emptyPiece()))
    setPcolors([...DEF_COLORS])
    setScore(null)
    setOut(null)
    setSnap(null)
    setStatus({ html: 'Đã xóa. Vẽ bàn + khối rồi Giải.', cls: '' })
  }

  return (
    <div className="studio">
      <header className="topbar">
        <div className="brand">
          <p className="brand-mark">XG</p>
          <div>
            <h1>Xếp Gạch Lab</h1>
            <p className="brand-sub">Đọc ảnh → chỉnh bàn → xem nước đi</p>
          </div>
        </div>
      </header>

      <div className="studio-grid">
        <UploadSection onFile={onFile} status={status} thumbUrl={thumbUrl} />

        <main className="stage" aria-label="Bàn làm việc">
          <div className="stage-bar">
            <h2>Bàn làm việc</h2>
            <button type="button" className="btn sm ghost" onClick={clearAll}>
              Xóa hết
            </button>
          </div>

          <div className="stage-board">
            <BoardGrid
              board={board}
              interactive
              onToggle={(r, c) => {
                setBoard((prev) => {
                  const next = prev.map((row) => row.slice())
                  next[r][c] = !next[r][c]
                  return next
                })
                if (!board[r][c]) {
                  setColors((prev) => ({ ...prev, [`${r},${c}`]: prev[`${r},${c}`] || '#c9a23a' }))
                }
              }}
            />
          </div>

          <div className="stage-tray">
            <span className="kicker-line">Ba khối trên khay · chạm để sửa</span>
            <PieceTray
              pieces={pieces}
              pcolors={pcolors}
              onToggle={(pi, r, c) => {
                setPieces((prev) => {
                  const next = prev.map((g) => g.map((row) => row.slice()))
                  next[pi][r][c] = !next[pi][r][c]
                  return next
                })
              }}
            />
          </div>
        </main>
      </div>

      <div className="dock" role="region" aria-label="Tuỳ chọn giải">
        <div className="dock-group">
          <span className="dock-label">Chuỗi</span>
          <div className="seg">
            {(
              [
                [300, 'Tím 300'],
                [100, 'Xanh 100'],
                [0, 'Không'],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                className={`seg-btn${chain === v ? ' on' : ''}${v === 300 ? ' purple' : v === 100 ? ' green' : ''}`}
                aria-pressed={chain === v}
                onClick={() => setChain(v)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="dock-group">
          <span className="dock-label">Trợ giúp</span>
          <div className="seg">
            {(
              [
                ['H', 'Tg1'],
                ['B', 'Bom'],
                ['X', 'Xóa'],
              ] as const
            ).map(([h, label]) => (
              <button
                key={h}
                type="button"
                className={`seg-btn${helpersOn[h] ? ' on' : ''}`}
                aria-pressed={helpersOn[h]}
                onClick={() => setHelpersOn((prev) => ({ ...prev, [h]: !prev[h] }))}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="dock-group score-group">
          <label className="dock-label" htmlFor="score">
            Điểm
          </label>
          <input
            type="number"
            id="score"
            inputMode="numeric"
            placeholder="—"
            value={score ?? ''}
            onChange={(e) => {
              const v = e.target.value
              setScore(v === '' ? null : Number(v))
            }}
          />
        </div>

        <button
          type="button"
          className="btn primary dock-solve"
          onClick={() => runSolve()}
        >
          {loading ? 'Đang giải…' : 'Giải'}
        </button>
      </div>

      <ResultSection
        loading={loading}
        snap={snap}
        out={out}
        pick={pick}
        onPick={setPick}
      />
    </div>
  )
}
