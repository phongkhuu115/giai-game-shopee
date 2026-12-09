import { createWorker, PSM } from 'tesseract.js'
import { DEF_COLORS, type ChainValue, type ColorMap, type DetectResult, type PieceGrid } from './types'

type RGB = [number, number, number]

function runs(fl: boolean[]) {
  const o: [number, number][] = []
  let i = 0
  while (i < fl.length) {
    if (fl[i]) {
      let j = i
      while (j < fl.length && fl[j]) j++
      o.push([i, j - 1])
      i = j
    } else i++
  }
  return o
}

function isBoardGreen(p: RGB) {
  return p[0] < 90 && p[1] > 140 && p[2] > 80 && p[2] < 160 && p[1] > p[2] + 25
}

function isTray(p: RGB) {
  // Viền khay (xanh xám) — dùng để tìm khung
  return p[0] > 35 && p[0] < 90 && p[1] > 70 && p[1] < 120 && p[2] > 105 && p[2] < 165
}

function isTrayBg(p: RGB) {
  // Nền trong khay: xanh navy tối, không bão hòa
  const max = Math.max(p[0], p[1], p[2])
  const min = Math.min(p[0], p[1], p[2])
  return max < 110 && p[2] >= p[1] && p[2] > p[0] + 15 && max - min < 80
}

function bright(p: RGB) {
  return Math.max(p[0], p[1], p[2]) > 115
}

/** Gạch trên khay: màu neon bão hòa, không phải nền tối. */
function isPieceInk(p: RGB) {
  const max = Math.max(p[0], p[1], p[2])
  const min = Math.min(p[0], p[1], p[2])
  return max > 130 && max - min > 35 && !isTrayBg(p) && !isBoardGreen(p)
}

function isPurplePill(p: RGB) {
  return p[2] > 160 && p[0] > 80 && p[0] < 220 && p[1] < 180 && p[2] - p[1] > 30
}

function isScoreText(p: RGB) {
  return p[0] > 200 && p[1] > 200 && p[2] > 200
}

async function ocrScore(
  data: Uint8ClampedArray,
  W: number,
  H: number,
  left: number,
  right: number,
  top: number,
  cw: number,
): Promise<number | null> {
  const y0 = Math.max(0, Math.round(top - 1.8 * cw))
  const y1 = Math.max(y0 + 8, Math.round(top - 0.15 * cw))
  const x0 = Math.max(0, Math.round(left + 1.5 * cw))
  const x1 = Math.min(W, Math.round(right - 1.5 * cw))
  if (y1 <= y0 || x1 <= x0) return null

  // Find purple score-pill bounding box inside the search band
  let bx0 = x1
  let bx1 = x0
  let by0 = y1
  let by1 = y0
  let purple = 0
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const i = (y * W + x) * 4
      const p: RGB = [data[i], data[i + 1], data[i + 2]]
      if (isPurplePill(p)) {
        purple++
        if (x < bx0) bx0 = x
        if (x > bx1) bx1 = x
        if (y < by0) by0 = y
        if (y > by1) by1 = y
      }
    }
  }
  if (purple < 40 || bx1 - bx0 < 20 || by1 - by0 < 8) return null

  const padX = Math.round((bx1 - bx0) * 0.06)
  const padY = Math.round((by1 - by0) * 0.15)
  const sx = Math.max(0, bx0 - padX)
  const sy = Math.max(0, by0 - padY)
  const sw = Math.min(W - sx, bx1 - bx0 + 2 * padX)
  const sh = Math.min(H - sy, by1 - by0 + 2 * padY)
  if (sw < 20 || sh < 8) return null

  const scale = 3
  const cv = document.createElement('canvas')
  cv.width = sw * scale
  cv.height = sh * scale
  const ctx = cv.getContext('2d')!
  const img = ctx.createImageData(cv.width, cv.height)
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const si = ((sy + y) * W + (sx + x)) * 4
      const p: RGB = [data[si], data[si + 1], data[si + 2]]
      // White digits on purple → black digits on white for OCR
      const ink = isScoreText(p) || (bright(p) && !isPurplePill(p) && p[0] > 160)
      const v = ink ? 0 : 255
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const di = ((y * scale + dy) * cv.width + (x * scale + dx)) * 4
          img.data[di] = v
          img.data[di + 1] = v
          img.data[di + 2] = v
          img.data[di + 3] = 255
        }
      }
    }
  }
  ctx.putImageData(img, 0, 0)

  try {
    const worker = await createWorker('eng')
    await worker.setParameters({
      tessedit_char_whitelist: '0123456789',
      tessedit_pageseg_mode: PSM.SINGLE_LINE,
    })
    const { data: result } = await worker.recognize(cv)
    await worker.terminate()
    const digits = (result.text || '').replace(/\D/g, '')
    if (digits.length >= 3 && digits.length <= 7) {
      const n = Number(digits)
      if (Number.isFinite(n) && n > 0) return n
    }
  } catch {
    // fall through to heuristic
  }

  // Fallback: count bright digit-like blobs left-to-right (length only sanity)
  return null
}

export async function detectFromImage(img: HTMLImageElement): Promise<DetectResult> {
  const W = img.naturalWidth
  const H = img.naturalHeight
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const ctx = cv.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0)
  const D = ctx.getImageData(0, 0, W, H).data
  const P = (x: number, y: number): RGB => {
    const i = (y * W + x) * 4
    return [D[i], D[i + 1], D[i + 2]]
  }

  const rowFlag: boolean[] = []
  for (let y = 0; y < H; y++) {
    let c = 0
    for (let x = 0; x < W; x += 2) if (isBoardGreen(P(x, y))) c++
    rowFlag.push((c * 2) / W > 0.6)
  }
  const g = runs(rowFlag)
  let top: number | null = null
  let bot: number | null = null
  outer: for (let i = 0; i < g.length; i++) {
    for (let j = i + 1; j < g.length; j++) {
      const t = g[i][1] + 1
      const b = g[j][0] - 1
      if (b - t > W * 0.5) {
        top = t
        bot = b
        break outer
      }
    }
  }
  if (top == null || bot == null) throw new Error('no board')

  let left: number | null = null
  let right: number | null = null
  for (const f of [0.5, 0.3, 0.7, 0.15, 0.85]) {
    const ym = Math.round(top + (bot - top) * f)
    const cg = runs(Array.from({ length: W }, (_, x) => isBoardGreen(P(x, ym))))
    if (cg.length >= 2) {
      left = cg[0][1] + 1
      right = cg[cg.length - 1][0] - 1
      if (right - left > W * 0.5) break
    }
  }
  if (left == null || right == null || right - left < W * 0.5) throw new Error('no sides')

  const cw = (right - left) / 8
  const ch = (bot - top) / 8
  const bd: boolean[][] = []
  const cols: ColorMap = {}
  for (let r = 0; r < 8; r++) {
    const row: boolean[] = []
    for (let c = 0; c < 8; c++) {
      const cx = left + (c + 0.5) * cw
      const cy = top + (r + 0.5) * ch
      let n = 0
      for (const dx of [-0.2, 0, 0.2]) {
        for (const dy of [-0.2, 0, 0.2]) {
          if (bright(P(Math.round(cx + dx * cw), Math.round(cy + dy * ch)))) n++
        }
      }
      const filled = n >= 5
      row.push(filled)
      if (filled) {
        const p = P(Math.round(cx), Math.round(cy + ch * 0.1))
        cols[`${r},${c}`] = `rgb(${p[0]},${p[1]},${p[2]})`
      }
    }
    bd.push(row)
  }

  // ---- tray + 3 pieces ----
  // Tìm khung khay: ưu tiên viền isTray, fallback nền navy + khoảng cách dưới board
  const y0 = bot + 5
  const y1 = Math.min(H - 1, Math.round(bot + cw * 4.5))
  const tf: boolean[] = []
  for (let y = y0; y < y1; y++) {
    let c = 0
    for (let x = left; x < right; x += 2) if (isTray(P(x, y))) c++
    tf.push((c * 2) / (right - left) > 0.45)
  }
  const tg = runs(tf)
  let tt: number
  let tb: number
  if (tg.length >= 2) {
    tt = y0 + tg[0][1] + 1
    tb = y0 + tg[tg.length - 1][0] - 1
  } else {
    // Fallback: dải ngay dưới board, cao ~2.2 ô board (tránh dual vào icon trợ giúp)
    tt = Math.round(bot + cw * 0.25)
    tb = Math.round(bot + cw * 2.2)
  }
  // Không cho khay quá cao (kéo vào icon trợ giúp) hoặc quá thấp
  tb = Math.min(tb, Math.round(bot + cw * 2.8))
  tt = Math.max(tt, bot + 3)
  if (tb - tt < cw * 0.8) {
    tt = Math.round(bot + cw * 0.25)
    tb = Math.round(bot + cw * 2.2)
  }

  const third = (right - left) / 3
  const cellGuess = cw * 0.46
  const pcs: PieceGrid[] = []
  const pcol: string[] = []

  for (let k = 0; k < 3; k++) {
    const x0 = Math.round(left + k * third)
    const x1 = Math.round(left + (k + 1) * third)
    const padX = Math.max(4, Math.round(third * 0.06))
    const padY = Math.max(4, Math.round((tb - tt) * 0.06))

    let bx0 = 1e9
    let bx1 = -1
    let by0 = 1e9
    let by1 = -1
    for (let y = tt + padY; y < tb - padY; y++) {
      for (let x = x0 + padX; x < x1 - padX; x++) {
        if (isPieceInk(P(x, y))) {
          if (x < bx0) bx0 = x
          if (x > bx1) bx1 = x
          if (y < by0) by0 = y
          if (y > by1) by1 = y
        }
      }
    }

    const grid: PieceGrid = Array.from({ length: 5 }, () => Array(5).fill(false))
    if (bx1 < 0 || by1 < 0) {
      pcs.push(grid)
      pcol.push(DEF_COLORS[k])
      continue
    }

    const bw = bx1 - bx0 + 1
    const bh = by1 - by0 + 1

    // Số ô = round(bbox / kích thước ô khay). Không search ±1 vì lưới mịn hơn
    // dễ “đặc” hết và thắng điểm dù sai (vd 4×4/5×5 trên khối 3×3).
    const nc = Math.min(5, Math.max(1, Math.round(bw / cellGuess)))
    const nr = Math.min(5, Math.max(1, Math.round(bh / cellGuess)))
    const sw = bw / nc
    const sh = bh / nr
    const rad = Math.max(1, Math.round(Math.min(sw, sh) * 0.22))
    let col: string | null = null

    for (let r = 0; r < nr; r++) {
      for (let c = 0; c < nc; c++) {
        const cx = Math.round(bx0 + (c + 0.5) * sw)
        const cy = Math.round(by0 + (r + 0.5) * sh)
        let hit = 0
        let samples = 0
        let sum: RGB = [0, 0, 0]
        for (let dy = -rad; dy <= rad; dy++) {
          for (let dx = -rad; dx <= rad; dx++) {
            const p = P(cx + dx, cy + dy)
            samples++
            if (isPieceInk(p)) {
              hit++
              sum[0] += p[0]
              sum[1] += p[1]
              sum[2] += p[2]
            }
          }
        }
        if (hit / samples >= 0.4) {
          grid[r][c] = true
          if (!col) {
            col = `rgb(${Math.round(sum[0] / hit)},${Math.round(sum[1] / hit)},${Math.round(sum[2] / hit)})`
          }
        }
      }
    }

    pcs.push(grid)
    pcol.push(col || DEF_COLORS[k])
  }

  let pur = 0
  let tea = 0
  for (let y = Math.max(0, Math.round(top - 1.6 * cw)); y < top - 0.3 * cw; y += 3) {
    for (let x = Math.max(0, Math.round(left + 2 * cw)); x < Math.min(W, right - 2 * cw); x += 3) {
      const p = P(x, y)
      if (p[2] > 200 && p[0] > 100 && p[0] < 200 && p[1] < 200 && p[2] - p[1] > 40) pur++
      else if (p[1] > 170 && p[0] < 100 && p[2] > 120 && p[1] >= p[2] - 10) tea++
    }
  }
  const chain: ChainValue = pur > 150 && pur >= tea ? 300 : tea > 150 ? 100 : 0

  const score = await ocrScore(D, W, H, left, right, top, cw)

  return { board: bd, colors: cols, pieces: pcs, pcolors: pcol, chain, score }
}
