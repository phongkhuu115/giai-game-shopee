import { clearLines, findZones, fullLines } from '../lib/board'
import { bestMode, pts } from '../lib/solver'
import {
  MODE_NAME,
  type Board,
  type HelperMode,
  type SolveOutput,
  type SolveResult,
  type SolveSnap,
} from '../lib/types'
import { BoardGrid } from './BoardGrid'

type Props = {
  loading: boolean
  snap: SolveSnap | null
  out: SolveOutput | null
  pick: HelperMode | null
  onPick: (m: HelperMode) => void
}

type StepData = {
  key: string
  title: string
  gain?: number | string
  board: Board
  colors: Record<string, string>
  marks: {
    nw?: Set<string>
    bomb?: Set<string>
    hitRows?: Set<number>
    hitCols?: Set<number>
    zones?: { k: string; r: number; c: number; h: number; w: number }[]
  }
}

function buildSteps(snap: SolveSnap, res: SolveResult, base: number): StepData[] {
  const steps: StepData[] = []
  let B = snap.board.map((r) => r.slice())
  const C: Record<string, string> = {}

  steps.push({
    key: 'start',
    title: 'Ban đầu',
    board: B.map((r) => r.slice()),
    colors: {},
    marks: {},
  })

  let k = 0
  for (const st of res.path) {
    k++
    if (st.t === 'P') {
      const pc = snap.np[st.i]
      if (!pc) continue
      const nw = new Set<string>()
      pc.cells.forEach(([dr, dc]) => {
        const r = st.r + dr
        const c = st.c + dc
        B[r][c] = true
        C[`${r},${c}`] = snap.pcolors[st.i]
        nw.add(`${r},${c}`)
      })
      const lines = fullLines(B)
      const gain = lines.n ? (base ? base + 100 * (lines.n - 1) : 'nổ') : 0
      steps.push({
        key: String(k),
        title: `Khối ${st.i + 1} → ${st.r + 1},${st.c + 1}`,
        gain: gain || undefined,
        board: B.map((r) => r.slice()),
        colors: { ...C },
        marks: { nw, hitRows: new Set(lines.rows), hitCols: new Set(lines.cols) },
      })
      clearLines(B, lines)
    } else if (st.t === 'H') {
      B[st.r][st.c] = true
      C[`${st.r},${st.c}`] = 'tg'
      const nw = new Set([`${st.r},${st.c}`])
      const lines = fullLines(B)
      const gain = lines.n ? (base ? base + 100 * (lines.n - 1) : 'nổ') : 0
      steps.push({
        key: String(k),
        title: `Tg1 → ${st.r + 1},${st.c + 1}`,
        gain: gain || undefined,
        board: B.map((r) => r.slice()),
        colors: { ...C },
        marks: { nw, hitRows: new Set(lines.rows), hitCols: new Set(lines.cols) },
      })
      clearLines(B, lines)
    } else if (st.t === 'B') {
      const bomb = new Set<string>()
      for (const [y, x] of [
        [st.r, st.c],
        [st.r - 1, st.c],
        [st.r + 1, st.c],
        [st.r, st.c - 1],
        [st.r, st.c + 1],
      ] as const) {
        if (y < 0 || y > 7 || x < 0 || x > 7) continue
        bomb.add(`${y},${x}`)
        if (B[y][x]) B[y][x] = false
      }
      steps.push({
        key: String(k),
        title: `Bom → ${st.r + 1},${st.c + 1}`,
        board: B.map((r) => r.slice()),
        colors: { ...C },
        marks: { bomb },
      })
    } else if (st.t === 'X') {
      steps.push({
        key: String(k),
        title: `Xóa khối ${st.i + 1}`,
        board: B.map((r) => r.slice()),
        colors: { ...C },
        marks: {},
      })
    }
  }

  steps.push({
    key: 'end',
    title: 'Sau lượt',
    board: B.map((r) => r.slice()),
    colors: { ...C },
    marks: { zones: findZones(B) },
  })
  return steps
}

export function ResultSection({ loading, snap, out, pick, onPick }: Props) {
  return (
    <section className="playback" aria-labelledby="h-play" id="result">
      <div className="playback-head">
        <h2 id="h-play">Playback</h2>
        <p className="lead-sm">Chọn phương án, kéo xuống để xem từng nước.</p>
      </div>

      {loading ? (
        <p className="playback-loading">
          <span className="spin" />
          Đang thử mọi cách đặt…
        </p>
      ) : null}

      {!loading && snap && out ? <PlaybackBody snap={snap} out={out} pick={pick} onPick={onPick} /> : null}

      {!loading && !out ? (
        <p className="hint">Chỉnh bàn / khối rồi bấm Giải để xem playback.</p>
      ) : null}
    </section>
  )
}

function PlaybackBody({
  snap,
  out,
  pick,
  onPick,
}: {
  snap: SolveSnap
  out: SolveOutput
  pick: HelperMode | null
  onPick: (m: HelperMode) => void
}) {
  const bm = bestMode(out)
  if (!bm) {
    return (
      <div className="verdict-block">
        <p className="verdict">Không còn cách nào xếp hết các khối.</p>
        <p className="sub">Bật thêm trợ giúp hoặc kiểm tra lại bàn cờ.</p>
      </div>
    )
  }

  const show = pick || bm
  const r = out[show]!
  const base = snap.chain
  const p = pts(r, base)
  const kept = r.events > 0 || r.xoa
  const placedCells =
    r.path.filter((s) => s.t === 'P').reduce((a, s) => a + (snap.np[s.i]?.cells.length || 0), 0) +
    (r.path.some((s) => s.t === 'H') ? 1 : 0)
  const afterScore = snap.score != null ? snap.score + p + placedCells : null
  const steps = buildSteps(snap, r, base)

  return (
    <>
      <div className="plan-row" role="listbox" aria-label="Phương án">
        {(['N', 'H', 'B', 'X'] as HelperMode[]).map((m) => {
          if (!(m in out)) return null
          const rr = out[m]
          const active = m === show
          const dead = !rr
          return (
            <button
              key={m}
              type="button"
              role="option"
              aria-selected={active}
              className={`plan-card${active ? ' on' : ''}${dead ? ' dead' : ''}${m === bm ? ' best' : ''}`}
              disabled={dead}
              onClick={() => rr && onPick(m)}
            >
              <span className="plan-name">
                {MODE_NAME[m]}
                {m === bm ? ' · best' : ''}
              </span>
              {rr ? (
                <>
                  <span className="plan-score">
                    {base ? `+${pts(rr, base).toLocaleString('vi-VN')}` : `${rr.events} nổ`}
                  </span>
                  <span className="plan-meta">
                    {rr.events > 0 || rr.xoa ? 'Giữ chuỗi' : 'Mất chuỗi'} · {rr.final.q} ô 3×3 ·{' '}
                    {rr.final.cells} ô
                  </span>
                </>
              ) : (
                <span className="plan-meta">Chết</span>
              )}
            </button>
          )
        })}
      </div>

      <div className="verdict-block">
        <p className="verdict">
          {show === 'N' ? 'Không cần trợ giúp' : (
            <>
              Dùng <b>{MODE_NAME[show]}</b>
            </>
          )}
          {base ? (
            <>
              {' '}
              · <b>+{p.toLocaleString('vi-VN')}</b>
            </>
          ) : (
            <> · nổ {r.events} lần</>
          )}
        </p>
        <div className="pills">
          <span className={`pill ${kept ? 'g' : 'b'}`}>{kept ? 'Giữ chuỗi' : 'Mất chuỗi'}</span>
          <span className={`pill ${r.final.q ? 'g' : 'w'}`}>
            {r.final.q ? `${r.final.q} chỗ 3×3` : 'Hết 3×3'}
          </span>
          <span className={`pill ${r.final.h ? 'g' : 'w'}`}>
            {r.final.h ? 'Có' : 'Không'} ngang 5
          </span>
          <span className={`pill ${r.final.v ? 'g' : 'w'}`}>
            {r.final.v ? 'Có' : 'Không'} dọc 5
          </span>
        </div>
        {afterScore != null ? (
          <p className="sub">
            Điểm sau lượt ~ <b>{afterScore.toLocaleString('vi-VN')}</b>
          </p>
        ) : null}
        {!out.N ? (
          <p className="sub warn">Không dùng trợ giúp thì chết.</p>
        ) : null}
      </div>

      <div className="legend">
        <span>
          <i className="sw" style={{ outline: '2px solid var(--new)' }} />
          vừa đặt
        </span>
        <span>
          <i className="sw" style={{ outline: '2px solid var(--hit)' }} />
          sắp nổ
        </span>
        <span>
          <i className="sw" style={{ border: '2px dashed var(--z3)' }} />
          3×3
        </span>
        <span>
          <i className="sw" style={{ background: 'var(--old)' }} />
          sẵn có
        </span>
      </div>

      <div className="filmstrip" aria-label={`Các bước ${MODE_NAME[show]}`}>
        {steps.map((s, i) => (
          <article key={s.key} className="frame">
            <header className="frame-head">
              <span className="frame-idx">{i === 0 ? '0' : i === steps.length - 1 ? '∞' : String(i)}</span>
              <h3 title={s.title}>{s.title}</h3>
              {s.gain != null ? <span className="gain">+{s.gain}</span> : null}
            </header>
            <BoardGrid board={s.board} small marks={{ ...s.marks, colors: s.colors }} />
          </article>
        ))}
      </div>
    </>
  )
}
