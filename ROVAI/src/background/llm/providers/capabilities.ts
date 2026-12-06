import type { Tool } from '../../../shared/llm/types';
import { hasSlot } from './slots';
import type { Slot } from '../../../shared/providers/types';

/** Tools that only make sense when a slot is served by a provider; hidden from the model otherwise. */
const TOOL_NEEDS: Record<string, Slot> = {
  generate_image: 'image',
};

/** Removes tools whose required capability has no provider, so the model is never offered a dead tool. */
export async function offerableTools<T extends Pick<Tool, 'name'>>(tools: T[]): Promise<T[]> {
  const needed = [...new Set(tools.map((t) => TOOL_NEEDS[t.name]).filter(Boolean))] as Slot[];
  if (needed.length === 0) return tools;
  const ready = new Map<Slot, boolean>(await Promise.all(needed.map(async (s) => [s, await hasSlot(s)] as const)));
  return tools.filter((t) => !TOOL_NEEDS[t.name] || ready.get(TOOL_NEEDS[t.name]));
}
