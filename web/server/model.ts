// Server-side view of the data model: the shared types plus the answer keys
// that must never be sent to the browser.
export * from '../shared/types.ts';
import type { InteractionType, PublicInteraction } from '../shared/types.ts';

export interface Interaction {
  type: InteractionType;
  prompt: string;
  options?: string[];
  correctIndex?: number;
  /** order: the items in their correct order. */
  items?: string[];
  /** free / teach_back: the ideas a good answer contains. */
  keyIdeas?: string[];
  explanation?: string;
}

export function toPublic(i: Interaction, shuffled?: string[]): PublicInteraction {
  return { type: i.type, prompt: i.prompt, options: i.options, items: shuffled ?? i.items };
}
