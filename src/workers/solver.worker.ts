import { solve } from '../lib/solver'
import type { HelperMode, SolveResult } from '../lib/types'

export type WorkerJob = {
  board: number[]
  pieces: (number[] | null)[]
  modes: HelperMode[]
}

export type WorkerMsg =
  | { progress: HelperMode }
  | { done: Partial<Record<HelperMode, SolveResult | null>> }

self.onmessage = (e: MessageEvent<WorkerJob>) => {
  const { board, pieces, modes } = e.data
  const out: Partial<Record<HelperMode, SolveResult | null>> = {}
  for (const m of modes) {
    out[m] = solve(board, pieces, m)
    ;(self as DedicatedWorkerGlobalScope).postMessage({ progress: m } satisfies WorkerMsg)
  }
  ;(self as DedicatedWorkerGlobalScope).postMessage({ done: out } satisfies WorkerMsg)
}
