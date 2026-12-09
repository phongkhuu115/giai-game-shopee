export type Board = boolean[][]
export type PieceGrid = boolean[][]
export type ColorMap = Record<string, string>
export type ChainValue = 0 | 100 | 300
export type HelperMode = 'N' | 'H' | 'B' | 'X'
export type HelpersOn = Record<'H' | 'B' | 'X', boolean>

export type NormPiece = {
  rows: number[]
  cells: [number, number][]
  h: number
  w: number
} | null

export type DetectResult = {
  board: Board
  colors: ColorMap
  pieces: PieceGrid[]
  pcolors: string[]
  chain: ChainValue
  score: number | null
}

export type Metrics = {
  q: number
  h: boolean
  v: boolean
  cells: number
}

export type PathStep =
  | { t: 'P'; i: number; r: number; c: number; n: number }
  | { t: 'H'; r: number; c: number; n: number }
  | { t: 'B'; r: number; c: number }
  | { t: 'X'; i: number }

export type SolveResult = {
  score: number
  events: number
  xoa: boolean
  xlast?: boolean
  final: Metrics
  path: PathStep[]
}

export type SolveOutput = Partial<Record<HelperMode, SolveResult | null>>

export type SolveSnap = {
  board: Board
  colors: ColorMap
  np: NormPiece[]
  pcolors: string[]
  chain: ChainValue
  score: number | null
}

export const MODE_NAME: Record<HelperMode, string> = {
  N: 'Không trợ giúp',
  H: 'Tg1',
  B: 'Bom',
  X: 'Xóa Gạch',
}

export const DEF_COLORS = ['#e9014f', '#8d3dcf', '#6de500']
export const BOARD_SIZE = 8
export const PIECE_SIZE = 5
