import { PIECE_SIZE, type PieceGrid } from '../lib/types'

type Props = {
  pieces: PieceGrid[]
  pcolors: string[]
  onToggle?: (pi: number, r: number, c: number) => void
}

export function PieceTray({ pieces, pcolors, onToggle }: Props) {
  return (
    <div className="tray">
      {pieces.map((g, i) => (
        <div key={i} className="piece">
          <div className="pname">Khối {i + 1}</div>
          <div className="pgrid">
            {Array.from({ length: PIECE_SIZE * PIECE_SIZE }, (_, idx) => {
              const r = Math.floor(idx / PIECE_SIZE)
              const c = idx % PIECE_SIZE
              const on = g[r][c]
              return (
                <button
                  key={idx}
                  type="button"
                  className="pcell"
                  aria-label={`Khối ${i + 1} ô ${r + 1},${c + 1}`}
                  style={on ? { background: pcolors[i] } : undefined}
                  onClick={() => onToggle?.(i, r, c)}
                />
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
