import type Anthropic from '@anthropic-ai/sdk';

export type { Anthropic };
export type MessageParam = Anthropic.MessageParam;
export type ContentBlockParam = Anthropic.ContentBlockParam;
export type ToolUseBlock = Anthropic.ToolUseBlock;
export type ToolResultBlockParam = Anthropic.ToolResultBlockParam;
export type Message = Anthropic.Message;
export type Tool = Anthropic.Tool;

export interface LLMConfig {
  /** True when the Chat slot has a provider and model. */
  configured: boolean;
  /** Pre-migration single-provider key (read-only; providers hold their own secrets now). */
  apiKey?: string;
  model: string;
  baseUrl: string;
  temperature?: number;
  maxTokens?: number;
}
