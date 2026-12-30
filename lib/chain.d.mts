export type ChainState = 'built' | 'stopped' | 'next' | 'waiting' | 'not reached'
export interface ChainBatch {
  /** The batch letter ("A"), or the ID of an item with no batch ("BD-9"). */
  name: string
  state: ChainState
  /** Stopped: the chat's own sentence, or null when it gave none. */
  why: string | null
  /** When its report was saved (ISO); null = no report, or GitHub did not say. */
  at: string | null
  report: { date: string; heading: string; text: string } | null
}
export interface Chain {
  startedOn: string
  startedAt: string | null
  /** null = the chat has not written its end line. */
  endedOn: string | null
  endedAt: string | null
  /** The newest line of the chain: its day, and when it was saved. */
  lastOn: string
  lastAt: string | null
  batches: ChainBatch[]
}
export function isChainLine(heading: string): boolean
export function parseChain(text: string | null | undefined, timeOf?: (line: number) => string | null): Chain | null
