import { BOARD_SIZE, PIECE_SIZE, type Board, type NormPiece, type PieceGrid } from './types'

export function emptyBoard(): Board {
  return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(false))
}

export function emptyPiece(): PieceGrid {
  return Array.from({ length: PIECE_SIZE }, () => Array(PIECE_SIZE).fill(false))
}

export function toGrid5(rows: string[]): PieceGrid {
  const g = emptyPiece()
  rows.forEach((s, r) => {
    ;[...s].forEach((ch, c) => {
      if (r < PIECE_SIZE && c < PIECE_SIZE) g[r][c] = ch === 'X'
    })
  })
  return g
}

export function boardFromStrings(rows: string[]): Board {
  return rows.map((r) => [...r].map((ch) => ch === 'X'))
}

export function boardToMasks(board: Board): number[] {
  return board.map((row) => row.reduce((m, v, c) => m | (v ? 1 << c : 0), 0))
}

export function normPiece(g: PieceGrid): NormPiece {
  let r0 = PIECE_SIZE
  let r1 = -1
  let c0 = PIECE_SIZE
  let c1 = -1
  for (let r = 0; r < PIECE_SIZE; r++) {
    for (let c = 0; c < PIECE_SIZE; c++) {
      if (g[r][c]) {
        r0 = Math.min(r0, r)
        r1 = Math.max(r1, r)
        c0 = Math.min(c0, c)
        c1 = Math.max(c1, c)
      }
    }
  }
  if (r1 < 0) return null
  const rows: number[] = []
  const cells: [number, number][] = []
  for (let r = r0; r <= r1; r++) {
    let m = 0
    for (let c = c0; c <= c1; c++) {
      if (g[r][c]) {
        m |= 1 << (c - c0)
        cells.push([r - r0, c - c0])
      }
    }
    rows.push(m)
  }
  return { rows, cells, h: r1 - r0 + 1, w: c1 - c0 + 1 }
}

export function fullLines(B: Board) {
  const rows: number[] = []
  const cols: number[] = []
  for (let r = 0; r < BOARD_SIZE; r++) if (B[r].every(Boolean)) rows.push(r)
  for (let c = 0; c < BOARD_SIZE; c++) if (B.every((row) => row[c])) cols.push(c)
  return { rows, cols, n: rows.length + cols.length }
}

export function clearLines(B: Board, lines: { rows: number[]; cols: number[] }) {
  lines.rows.forEach((r) => {
    for (let c = 0; c < BOARD_SIZE; c++) B[r][c] = false
  })
  lines.cols.forEach((c) => {
    for (let r = 0; r < BOARD_SIZE; r++) B[r][c] = false
  })
}

export type Zone = { k: 'q' | 'h' | 'v'; r: number; c: number; h: number; w: number }

export function findZones(B: Board): Zone[] {
  const z: Zone[] = []
  outer: for (let r = 0; r <= 5; r++) {
    for (let c = 0; c <= 5; c++) {
      let ok = true
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (B[r + i][c + j]) ok = false
      if (ok) {
        z.push({ k: 'q', r, c, h: 3, w: 3 })
        break outer
      }
    }
  }
  let bh: Zone | null = null
  for (let r = 0; r < BOARD_SIZE; r++) {
    let st = 0
    for (let c = 0; c <= BOARD_SIZE; c++) {
      if (c === BOARD_SIZE || B[r][c]) {
        const len = c - st
        if (len >= 5 && (!bh || len > bh.w)) bh = { k: 'h', r, c: st, h: 1, w: len }
        st = c + 1
      }
    }
  }
  if (bh) z.push(bh)
  let bv: Zone | null = null
  for (let c = 0; c < BOARD_SIZE; c++) {
    let st = 0
    for (let r = 0; r <= BOARD_SIZE; r++) {
      if (r === BOARD_SIZE || B[r][c]) {
        const len = r - st
        if (len >= 5 && (!bv || len > bv.h)) bv = { k: 'v', r: st, c, h: len, w: 1 }
        st = r + 1
      }
    }
  }
  if (bv) z.push(bv)
  return z
}
