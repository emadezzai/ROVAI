import type Anthropic from '@anthropic-ai/sdk';

export class ConversationHistory {
  public taskId: string;
  public messages: Anthropic.MessageParam[];
  public systemContext: string;

  constructor(taskId: string, initialMessages?: Anthropic.MessageParam[], systemContext = '') {
    this.taskId = taskId;
    this.messages = initialMessages ? [...initialMessages] : [];
    this.systemContext = systemContext;
  }

  public addUserMessage(content: string | Anthropic.ContentBlockParam[]): void {
    const incomingBlocks: Anthropic.ContentBlockParam[] =
      typeof content === 'string' ? [{ type: 'text', text: content }] : content;
    const lastMsg = this.messages[this.messages.length - 1];
    // Merge into an existing trailing user message (e.g. tool_result followed by
    // observation) so we never send two consecutive role:"user" turns to strict APIs.
    if (lastMsg && lastMsg.role === 'user') {
      const existingBlocks: Anthropic.ContentBlockParam[] =
        typeof lastMsg.content === 'string'
          ? [{ type: 'text', text: lastMsg.content }]
          : [...lastMsg.content];
      lastMsg.content = [...existingBlocks, ...incomingBlocks];
      return;
    }
    this.messages.push({
      role: 'user',
      content,
    });
  }

  /** Replace all base64 image blocks with text placeholders (fallback for text-only models). */
  public stripImages(): boolean {
    let stripped = false;
    for (const msg of this.messages) {
      if (!Array.isArray(msg.content)) continue;
      for (let j = 0; j < msg.content.length; j++) {
        if (msg.content[j].type === 'image') {
          msg.content[j] = { type: 'text', text: '[screenshot omitted — continue using page text & snapshot]' };
          stripped = true;
        }
      }
    }
    return stripped;
  }

  public addAssistantMessage(
    content?: string | Anthropic.ContentBlockParam[],
    toolUses?: Array<{ id: string; name: string; input?: Record<string, unknown> }>,
  ): void {
    const blocks: Anthropic.ContentBlockParam[] = [];

    if (typeof content === 'string') {
      if (content.trim()) {
        blocks.push({
          type: 'text',
          text: content,
        });
      }
    } else if (Array.isArray(content)) {
      blocks.push(...content);
    }

    if (toolUses && toolUses.length > 0) {
      const existingIds = new Set(
        blocks
          .filter((b): b is Anthropic.ToolUseBlockParam => b.type === 'tool_use')
          .map((b) => b.id),
      );
      for (const tu of toolUses) {
        if (existingIds.has(tu.id)) continue;
        blocks.push({
          type: 'tool_use',
          id: tu.id,
          name: tu.name,
          input: tu.input || {},
        });
      }
    }

    if (blocks.length === 0) {
      blocks.push({
        type: 'text',
        text: '',
      });
    }

    this.messages.push({
      role: 'assistant',
      content: blocks,
    });
  }

  public addToolResult(toolUseId: string, result: unknown, isError = false): void {
    const formattedResult =
      typeof result === 'string'
        ? result
        : typeof result === 'object' &&
            result !== null &&
            'content' in result &&
            typeof (result as Record<string, unknown>).content === 'string'
          ? ((result as Record<string, unknown>).content as string)
          : JSON.stringify(result ?? '');

    const toolResultBlock: Anthropic.ToolResultBlockParam = {
      type: 'tool_result',
      tool_use_id: toolUseId,
      content: formattedResult,
      is_error: isError,
    };

    const lastMsg = this.messages[this.messages.length - 1];
    if (lastMsg && lastMsg.role === 'user' && Array.isArray(lastMsg.content)) {
      // Check if last message already contains tool results, then append to it
      const hasToolResult = (lastMsg.content as unknown[]).some(
        (b) => typeof b === 'object' && b !== null && (b as Record<string, unknown>).type === 'tool_result',
      );
      if (hasToolResult) {
        (lastMsg.content as Anthropic.ContentBlockParam[]).push(toolResultBlock);
        return;
      }
    }

    this.messages.push({
      role: 'user',
      content: [toolResultBlock],
    });
  }

  public addSystemMessage(content: string): void {
    if (this.systemContext) {
      this.systemContext += `\n\n${content}`;
    } else {
      this.systemContext = content;
    }
  }

  public getSystemMessage(): string {
    return this.systemContext;
  }

  public toAnthropicMessages(): Anthropic.MessageParam[] {
    return this.messages;
  }

  public getTokenEstimate(): number {
    return this.messages.reduce((sum, m) => sum + Math.ceil(JSON.stringify(m).length / 4), 0);
  }

  /**
   * Trims messages to fit within maxTokens.
   * First strips old base64 images (keeping the 2 most recent) so screenshots
   * don't blow up context on long multi-step runs; then drops oldest middle turns
   * while preserving the initial user prompt and user-first role invariant.
   */
  public trim(maxTokens: number): void {
    if (this.getTokenEstimate() <= maxTokens) {
      return;
    }

    // Pass 1: Strip older image blocks, keeping at most the 2 most recent images.
    const imageLocations: Array<{ msgIdx: number; blockIdx: number }> = [];
    for (let i = 0; i < this.messages.length; i++) {
      const content = this.messages[i].content;
      if (!Array.isArray(content)) continue;
      for (let j = 0; j < content.length; j++) {
        if (content[j].type === 'image') {
          imageLocations.push({ msgIdx: i, blockIdx: j });
        }
      }
    }
    const toStrip = imageLocations.slice(0, Math.max(0, imageLocations.length - 2));
    for (const loc of toStrip) {
      const msg = this.messages[loc.msgIdx];
      if (Array.isArray(msg.content)) {
        msg.content[loc.blockIdx] = { type: 'text', text: '[earlier screenshot omitted]' };
      }
    }

    if (this.getTokenEstimate() <= maxTokens) {
      return;
    }

    // Pass 2: Drop oldest middle messages while preserving message[0] (initial user prompt).
    const hasInitialUser = this.messages.length > 0 && this.messages[0].role === 'user';
    const startIndex = hasInitialUser ? 1 : 0;

    while (this.messages.length > startIndex + 2 && this.getTokenEstimate() > maxTokens) {
      this.messages.splice(startIndex, 1);
    }

    // Guarantee message[0] is always a user message.
    while (this.messages.length > 1 && this.messages[0].role !== 'user') {
      this.messages.shift();
    }
  }

  public clear(): void {
    this.messages = [];
    this.systemContext = '';
  }

  public toJSON(): { taskId: string; messages: Anthropic.MessageParam[]; systemContext: string } {
    return {
      taskId: this.taskId,
      messages: this.messages,
      systemContext: this.systemContext,
    };
  }

  public static fromJSON(data: {
    taskId: string;
    messages: Anthropic.MessageParam[];
    systemContext?: string;
  }): ConversationHistory {
    return new ConversationHistory(data.taskId, data.messages, data.systemContext || '');
  }
}
