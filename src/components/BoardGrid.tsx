import { Fragment } from 'react'
import { BOARD_SIZE, type Board } from '../lib/types'

type Props = {
  board: Board
  interactive?: boolean
  small?: boolean
  onToggle?: (r: number, c: number) => void
  marks?: {
    nw?: Set<string>
    bomb?: Set<string>
    hitRows?: Set<number>
    hitCols?: Set<number>
    colors?: Record<string, string>
    zones?: { k: string; r: number; c: number; h: number; w: number }[]
  }
}

export function BoardGrid({ board, interactive, small, onToggle, marks }: Props) {
  const colors = marks?.colors || {}
  return (
    <div className={`board${small ? ' small' : ''}`} role="grid" aria-label="Bàn cờ 8×8">
      <div className="ax" style={{ gridRow: 1, gridColumn: 1 }} />
      {Array.from({ length: BOARD_SIZE }, (_, c) => (
        <div key={`axc-${c}`} className="ax" style={{ gridRow: 1, gridColumn: c + 2 }}>
          {c + 1}
        </div>
      ))}
      {board.map((row, r) => (
        <Fragment key={`row-${r}`}>
          <div className="ax" style={{ gridRow: r + 2, gridColumn: 1 }}>
            {r + 1}
          </div>
          {row.map((filled, c) => {
            const k = `${r},${c}`
            const col = colors[k]
            const cls = [
              'bcell',
              filled ? '' : 'empty',
              marks?.nw?.has(k) ? 'new' : '',
              marks?.bomb?.has(k) ? 'bomb' : '',
              marks?.hitRows?.has(r) || marks?.hitCols?.has(c) ? 'hit' : '',
              col === 'tg' ? 'tg' : '',
            ]
              .filter(Boolean)
              .join(' ')
            const style: React.CSSProperties = {
              gridRow: r + 2,
              gridColumn: c + 2,
            }
            if (filled) {
              if (col === 'tg') {
                style.background = 'linear-gradient(135deg,#ff5c7a,#ffd23f,#3ddc84,#22c3ee)'
              } else {
                style.background = col || 'var(--old)'
              }
            }
            if (interactive) {
              return (
                <button
                  key={k}
                  type="button"
                  className={cls}
                  style={style}
                  aria-label={`Hàng ${r + 1} cột ${c + 1}: ${filled ? 'có gạch' : 'trống'}`}
                  onClick={() => onToggle?.(r, c)}
                />
              )
            }
            return <div key={k} className={cls} style={style} />
          })}
        </Fragment>
      ))}
      {(marks?.zones || []).map((z, i) => (
        <div
          key={`z${i}`}
          className={`ov ${z.k}`}
          style={{
            gridRow: `${z.r + 2} / span ${z.h}`,
            gridColumn: `${z.c + 2} / span ${z.w}`,
          }}
        />
      ))}
    </div>
  )
}
