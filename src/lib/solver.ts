import type { HelperMode, Metrics, PathStep, SolveResult } from './types'

const FULL = 255

function popcount(n: number) {
  let c = 0
  while (n) {
    n &= n - 1
    c++
  }
  return c
}

function placements(shape: number[]) {
  const h = shape.length
  let w = 0
  shape.forEach((m) => {
    for (let b = 0; b < 8; b++) if ((m >> b) & 1) w = Math.max(w, b + 1)
  })
  const out: [number, number][] = []
  for (let r = 0; r <= 8 - h; r++) for (let c = 0; c <= 8 - w; c++) out.push([r, c])
  return out
}

function fits(b: number[], shape: number[], r: number, c: number) {
  for (let i = 0; i < shape.length; i++) {
    if (b[r + i] & (shape[i] << c)) return false
  }
  return true
}

function clearLines(b: number[]) {
  const rows: number[] = []
  let cm = FULL
  for (let i = 0; i < 8; i++) {
    if (b[i] === FULL) rows.push(i)
    cm &= b[i]
  }
  const cols: number[] = []
  for (let c = 0; c < 8; c++) if ((cm >> c) & 1) cols.push(c)
  const n = rows.length + cols.length
  if (n) {
    for (const i of rows) b[i] = 0
    if (cm) for (let i = 0; i < 8; i++) b[i] &= ~cm
  }
  return { n, rows, cols }
}

function metrics(b: number[]): Metrics {
  let q = 0
  for (let r = 0; r <= 5; r++) {
    for (let c = 0; c <= 5; c++) {
      const m = 7 << c
      if (!(b[r] & m) && !(b[r + 1] & m) && !(b[r + 2] & m)) q++
    }
  }
  let h = false
  for (let r = 0; r < 8 && !h; r++) {
    for (let c = 0; c <= 3; c++) {
      if (!(b[r] & (31 << c))) {
        h = true
        break
      }
    }
  }
  let v = false
  for (let c = 0; c < 8 && !v; c++) {
    let run = 0
    for (let r = 0; r < 8; r++) {
      if ((b[r] >> c) & 1) run = 0
      else {
        run++
        if (run >= 5) {
          v = true
          break
        }
      }
    }
  }
  let cells = 0
  for (let r = 0; r < 8; r++) cells += popcount(b[r])
  return { q, h, v, cells }
}

function key(res: SolveResult) {
  const f = res.final
  const kept = res.events > 0 || res.xoa ? 1 : 0
  return [res.score, kept, f.q > 0 ? 1 : 0, (f.h ? 1 : 0) + (f.v ? 1 : 0), f.q, -f.cells, res.xlast ? 1 : 0]
}

function better(a: SolveResult, b: SolveResult | null) {
  if (!b) return true
  const ka = key(a)
  const kb = key(b)
  for (let i = 0; i < ka.length; i++) {
    if (ka[i] !== kb[i]) return ka[i] > kb[i]
  }
  return false
}

export function solve(board0: number[], pieces: (number[] | null)[], mode: HelperMode) {
  const memo = new Map<string, SolveResult | null>()
  const P = pieces.map((p) => (p ? { shape: p, pl: placements(p) } : null))
  let fullMask = 0
  P.forEach((p, i) => {
    if (p) fullMask |= 1 << i
  })

  function rec(b: number[], rem: number, avail: boolean): SolveResult | null {
    const k = `${b.join(',')}|${rem}|${avail ? 1 : 0}`
    if (memo.has(k)) return memo.get(k)!

    if (rem !== 0) {
      let any = false
      for (let i = 0; i < P.length && !any; i++) {
        if (!(rem >> i & 1) || !P[i]) continue
        const sh = P[i]!.shape
        for (const [r, c] of P[i]!.pl) {
          if (fits(b, sh, r, c)) {
            any = true
            break
          }
        }
      }
      if (!any) {
        memo.set(k, null)
        return null
      }
    }

    let best: SolveResult | null = null
    if (rem === 0) {
      best = { score: 0, events: 0, xoa: false, final: metrics(b), path: [] }
      memo.set(k, best)
      return best
    }

    for (let i = 0; i < P.length; i++) {
      if (!(rem >> i & 1) || !P[i]) continue
      const sh = P[i]!.shape
      for (const [r, c] of P[i]!.pl) {
        if (!fits(b, sh, r, c)) continue
        const nb = b.slice()
        for (let j = 0; j < sh.length; j++) nb[r + j] |= sh[j] << c
        const cl = clearLines(nb)
        const child = rec(nb, rem & ~(1 << i), avail)
        if (!child) continue
        const gain = cl.n ? 300 + 100 * (cl.n - 1) : 0
        const res: SolveResult = {
          score: gain + child.score,
          events: child.events + (cl.n ? 1 : 0),
          xoa: child.xoa,
          xlast: child.xlast,
          final: child.final,
          path: [{ t: 'P', i, r, c, n: cl.n }, ...child.path],
        }
        if (better(res, best)) best = res
      }
    }

    if (avail) {
      if (mode === 'H') {
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            if ((b[r] >> c) & 1) continue
            const nb = b.slice()
            nb[r] |= 1 << c
            const cl = clearLines(nb)
            const child = rec(nb, rem, false)
            if (!child) continue
            const gain = cl.n ? 300 + 100 * (cl.n - 1) : 0
            const res: SolveResult = {
              score: gain + child.score,
              events: child.events + (cl.n ? 1 : 0),
              xoa: child.xoa,
              xlast: child.xlast,
              final: child.final,
              path: [{ t: 'H', r, c, n: cl.n }, ...child.path],
            }
            if (better(res, best)) best = res
          }
        }
      } else if (mode === 'B') {
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const nb = b.slice()
            let hit = 0
            for (const [y, x] of [
              [r, c],
              [r - 1, c],
              [r + 1, c],
              [r, c - 1],
              [r, c + 1],
            ] as const) {
              if (y < 0 || y > 7 || x < 0 || x > 7) continue
              if ((nb[y] >> x) & 1) {
                hit++
                nb[y] &= ~(1 << x)
              }
            }
            if (!hit) continue
            const child = rec(nb, rem, false)
            if (!child) continue
            const res: SolveResult = {
              score: child.score,
              events: child.events,
              xoa: child.xoa,
              xlast: child.xlast,
              final: child.final,
              path: [{ t: 'B', r, c }, ...child.path],
            }
            if (better(res, best)) best = res
          }
        }
      } else if (mode === 'X') {
        for (let i = 0; i < P.length; i++) {
          if (!(rem >> i & 1)) continue
          const child = rec(b, rem & ~(1 << i), false)
          if (!child) continue
          const res: SolveResult = {
            score: child.score,
            events: child.events,
            xoa: true,
            final: child.final,
            path: [{ t: 'X', i }, ...child.path] as PathStep[],
            xlast: child.path.length === 0,
          }
          if (better(res, best)) best = res
        }
      }
    }

    memo.set(k, best)
    return best
  }

  return rec(board0.slice(), fullMask, mode !== 'N')
}

export function pts(res: SolveResult | null | undefined, base: number) {
  if (!res) return 0
  return base === 300 ? res.score : base === 100 ? res.score - 200 * res.events : 0
}

export function keyR(r: SolveResult) {
  const f = r.final
  return [r.score, r.events > 0 || r.xoa ? 1 : 0, f.q > 0 ? 1 : 0, (f.h ? 1 : 0) + (f.v ? 1 : 0)]
}

export function bestMode(out: Partial<Record<HelperMode, SolveResult | null>>) {
  const order: HelperMode[] = ['N', 'H', 'X', 'B']
  let best: SolveResult | null = null
  let bm: HelperMode | null = null
  for (const m of order) {
    const r = out[m]
    if (!r) continue
    if (!best || cmp(r, best) > 0) {
      best = r
      bm = m
    }
  }
  return bm
}

function cmp(a: SolveResult, b: SolveResult) {
  const ka = keyR(a)
  const kb = keyR(b)
  for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i]
  return 0
}
