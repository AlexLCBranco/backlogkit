export const GO_PUBLIC: string
export const WHO: Record<string, string>
export interface GoPublicStep { done: boolean; /** "You", "Claude chat" or "Claude Code"; null = the line names nobody. */ who: string | null; text: string; /** BL-53: the heading of a "[notes: <heading>]" tag (cut from text). */ notes?: string; /** that notes section, or null when no heading has that text. */ section?: string | null }
export interface GoPublic { publicName: string | null; status: string | null; hasSteps: boolean; steps: GoPublicStep[]; notes: string }
export function parseGoPublic(text: string | null | undefined): GoPublic | null
