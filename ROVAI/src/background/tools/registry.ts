import type { ToolContext } from './context';

export interface ToolInputSchema {
  type: 'object';
  properties: Record<string, unknown>;
  required?: string[];
  [key: string]: unknown;
}

export interface ToolDefinition {
  name: string;
  description: string;
  input_schema: ToolInputSchema;
}

export type ToolHandler<TArgs = Record<string, unknown>, TResult = unknown> = (
  args: TArgs,
  context: ToolContext,
) => Promise<TResult> | TResult;

export interface RegisteredTool {
  definition: ToolDefinition;
  handler: ToolHandler;
}

export const TOOLS = new Map<string, RegisteredTool>();

export function register<TArgs = Record<string, unknown>, TResult = unknown>(
  name: string,
  definition: Omit<ToolDefinition, 'name'> & { name?: string },
  handler: ToolHandler<TArgs, TResult>,
): void {
  const fullDef: ToolDefinition = {
    name,
    description: definition.description || '',
    input_schema: definition.input_schema || { type: 'object', properties: {} },
  };
  TOOLS.set(name, { definition: fullDef, handler: handler as ToolHandler });
}

export function get(name: string): RegisteredTool | undefined {
  return TOOLS.get(name);
}

export function list(): ToolDefinition[] {
  return Array.from(TOOLS.values()).map((t) => t.definition);
}

export async function execute(
  name: string,
  args: unknown,
  context: ToolContext,
): Promise<unknown> {
  const tool = TOOLS.get(name);
  if (!tool) {
    throw new Error(`Unknown tool: ${name}`);
  }
  return await tool.handler((args ?? {}) as Record<string, unknown>, context);
}

export function clear(): void {
  TOOLS.clear();
}
