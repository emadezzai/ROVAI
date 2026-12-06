import type Anthropic from '@anthropic-ai/sdk';

export type ToolDefinition = Anthropic.Tool;

export const BROWSER_TOOLS: ToolDefinition[] = [
  {
    name: 'browser_act',
    description: [
      'Perform ONE real browser interaction on the active page (events are trusted, exactly like a human).',
      'Target elements with `target` by (in order of preference): `ref` = an element ref from page_snapshot',
      '(e.g. "e7" — fastest and most reliable), `text` = the visible label/button text,',
      '`role`+`name` = ARIA role and accessible name, or `selector` = a CSS selector from browser_read.',
      'Actions: click | hover | type | fill | select | scroll | scroll_to | drag | press | wait.',
      'For a dropdown / <select>, use action "select" with `target` pointing at the field (its label text works)',
      'and `text` = the visible option to choose (e.g. "العربية" or "Arabic"). Do NOT click a <select> then click an option.',
      'For a text field use action "type" with `target` and `text` (it clears the field first).',
      'The result tells you what actually changed (e.g. {changed:true,value:"ar"}). If changed is false or ok is false,',
      'the page did not update — read the page again and try a different target instead of repeating the same call.',
      'After editing form fields, click the Save / Apply / Update button, then verify with browser_read or take_screenshot.',
    ].join(' '),
    input_schema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: [
            'click',
            'hover',
            'type',
            'select',
            'fill',
            'scroll',
            'scroll_to',
            'drag',
            'press',
            'wait',
            'screenshot',
            'read',
          ],
        },
        target: {
          type: 'object',
          properties: {
            ref: { type: 'string' },
            selector: { type: 'string' },
            text: { type: 'string' },
            role: { type: 'string' },
            name: { type: 'string' },
            frameIndex: { type: 'number', default: 0 },
          },
        },
        text: { type: 'string' },
        delta: {
          type: 'object',
          properties: {
            x: { type: 'number' },
            y: { type: 'number' },
          },
        },
        timeout: { type: 'number' },
      },
      required: ['action'],
    },
  },
  {
    name: 'browser_act_batch',
    description:
      'Execute up to 8 ordered browser_act actions. Stop on the first failure, then verify the final state with browser_read.',
    input_schema: {
      type: 'object',
      properties: {
        actions: {
          type: 'array',
          maxItems: 8,
          items: { type: 'object' },
        },
      },
      required: ['actions'],
    },
  },
  {
    name: 'spawn_subagent',
    description:
      'Start a parallel browser-agent subtask for an independent objective. Use sparingly; each subagent has its own task lifecycle and must report a verified result.',
    input_schema: {
      type: 'object',
      properties: {
        prompt: { type: 'string' },
        activeTabId: { type: 'number' },
        parentTaskId: { type: 'string' },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'cancel_subagent',
    description: 'Cancel a running subagent by taskId when it is no longer needed or has failed.',
    input_schema: {
      type: 'object',
      properties: { taskId: { type: 'string' }, reason: { type: 'string' } },
      required: ['taskId'],
    },
  },
  {
    name: 'task_complete',
    description:
      'Declare the browser task complete only after browser_read or a screenshot verifies the requested end state. Include what was verified.',
    input_schema: {
      type: 'object',
      properties: {
        summary: { type: 'string' },
        success: { type: 'boolean', default: true },
      },
      required: ['summary'],
    },
  },
  {
    name: 'browser_get_url_content',
    description: 'Fetch full page content from URL (structured text + links).',
    input_schema: {
      type: 'object',
      properties: {
        url: { type: 'string' },
        max_tokens: { type: 'number', default: 50000 },
        include_links: { type: 'boolean', default: true },
      },
      required: ['url'],
    },
  },
  {
    name: 'open_page',
    description:
      'Open a URL in a NEW browser tab. Only use this when the user explicitly asks for a new tab (set newTab: true) or when working from the New Tab Page; otherwise use browser_navigate on the current active tab.',
    input_schema: {
      type: 'object',
      properties: {
        url: { type: 'string' },
        active: { type: 'boolean', default: true },
        newTab: { type: 'boolean', default: false, description: 'Set true only when the user explicitly asks for a new tab' },
      },
      required: ['url'],
    },
  },
  {
    name: 'close_browser_tabs',
    description: 'Close browser tabs by ID.',
    input_schema: {
      type: 'object',
      properties: {
        tab_ids: { type: 'array', items: { type: 'number' } },
        ask_confirmation: { type: 'boolean', default: true },
      },
      required: ['tab_ids'],
    },
  },
  {
    name: 'group_open_browser_tabs',
    description: 'Group browser tabs.',
    input_schema: {
      type: 'object',
      properties: {
        tab_ids: { type: 'array', items: { type: 'number' } },
        group_title: { type: 'string' },
        group_color: {
          type: 'string',
          enum: ['grey', 'blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan'],
        },
      },
      required: ['tab_ids'],
    },
  },
  {
    name: 'search_browser',
    description: 'Search browser history, bookmarks, or tabs.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        scope: {
          type: 'string',
          enum: ['history', 'bookmarks', 'tabs', 'recently_closed'],
        },
        max_results: { type: 'number', default: 10 },
        since: { type: 'string' },
      },
      required: ['query', 'scope'],
    },
  },
  {
    name: 'page_snapshot',
    description:
      'Capture the page as an indented accessibility tree where every actionable element carries a stable [ref=eN] (e.g. `- radio "print()" [ref=e7]`). Pass the ref to browser_act as target.ref — this is the fastest, most reliable way to hit the exact element. Re-snapshot after navigation or major DOM changes.',
    input_schema: {
      type: 'object',
      properties: {
        tabId: { type: 'number' },
        max_chars: { type: 'number', default: 40000 },
      },
    },
  },
  {
    name: 'browser_read',
    description:
      'Read the active page: visible text plus a structured DOM tree (tags, ids, classes, roles, labels) you can use to pick targets and CSS selectors for browser_act. Call this before acting on an unfamiliar page and again after acting to confirm the change landed.',
    input_schema: {
      type: 'object',
      properties: {
        tabId: { type: 'number' },
        max_chars: { type: 'number', default: 50000 },
      },
    },
  },
  {
    name: 'browser_navigate',
    description:
      'Navigate the CURRENT active browser tab to a specified URL (preferred default for navigating or searching on a site). Only set newTab: true if the user explicitly asks for a new tab.',
    input_schema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Destination URL to navigate to' },
        tabId: { type: 'number', description: 'Target tab ID to navigate' },
        newTab: { type: 'boolean', default: false, description: 'Whether to open in a new tab' },
      },
      required: ['url'],
    },
  },
  {
    name: 'search_tabs',
    description: 'Search open browser tabs by title or URL.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search term' },
      },
      required: ['query'],
    },
  },
  {
    name: 'take_screenshot',
    description:
      'Capture a screenshot of the visible tab area (or full page). The image is returned to you AND to the user; embed it in your written answer by placing its [[shot:N]] token (N from the tool result) on its own line where it belongs. Use it when explaining or summarizing a page visually.',
    input_schema: {
      type: 'object',
      properties: {
        tabId: { type: 'number' },
        fullPage: { type: 'boolean', default: false },
        rect: {
          type: 'object',
          description: 'Capture only this region of the visible tab (CSS pixels).',
          properties: {
            x: { type: 'number' },
            y: { type: 'number' },
            width: { type: 'number' },
            height: { type: 'number' },
          },
          required: ['x', 'y', 'width', 'height'],
        },
      },
    },
  },
  {
    name: 'create_file',
    description:
      'Write a generated file to the user\'s Downloads folder. ' +
      'Use this whenever the user says "save", "export", "download", "give me a file", ' +
      'or asks for a deliverable you produced (notes.md, summary.csv, data.json, ' +
      'cover-letter.txt, code.py, config.yaml, README.md, chart.svg, etc.). ' +
      'For text formats pass `content`; for binary assets (PNG/JPG/PDF) pass ' +
      '`contentBase64`. Set `saveAs: true` to make the browser prompt for a location.',
    input_schema: {
      type: 'object',
      properties: {
        fileName: {
          type: 'string',
          description: 'Output filename including extension (e.g. "notes.md", "chart.svg").',
        },
        content: {
          type: 'string',
          description: 'UTF-8 text content. Use this for text formats (Markdown, JSON, CSV, HTML, source code, etc.).',
        },
        contentBase64: {
          type: 'string',
          description: 'Base64-encoded binary content. Required for image/PDF/binary formats.',
        },
        mime: {
          type: 'string',
          description: 'MIME type of the file. Common defaults: text/markdown, application/json, text/csv.',
        },
        saveAs: {
          type: 'boolean',
          description: 'Show a "Save As" dialog instead of saving silently. Defaults to false.',
        },
      },
      required: ['fileName'],
    },
  },
  {
    name: 'export_conversation',
    description:
      'Save the conversation — or any Markdown you compose — as a real file: PDF, ' +
      'Markdown, Word (.docx) or Excel (.xlsx/.csv). Use it whenever the user asks to ' +
      'save, export, download or convert the chat, an answer, or a table ' +
      '("احفظ المحادثة word", "export this as PDF", "حوّل الجدول ده لإكسل"). Omit ' +
      '`content` to export the whole conversation; set it to export exactly the text ' +
      'you want. PDF opens a print-ready page where the user chooses "Save as PDF"; ' +
      'every other format downloads immediately.',
    input_schema: {
      type: 'object',
      properties: {
        format: {
          type: 'string',
          enum: ['pdf', 'markdown', 'docx', 'xlsx', 'csv'],
          description: 'Output format ("word" = docx, "excel" = xlsx).',
        },
        content: {
          type: 'string',
          description: 'Markdown to export. Omit for the whole conversation.',
        },
        title: { type: 'string', description: "Document title, in the user's language." },
        fileName: { type: 'string', description: 'Optional filename including extension.' },
        rows: {
          type: 'array',
          description:
            'Rows for xlsx/csv as an array of arrays (first row = headers). Omit to use ' +
            'the Markdown tables in `content`, or the conversation itself.',
          items: { type: 'array', items: { type: 'string' } },
        },
        sheetName: { type: 'string', description: 'Worksheet name for xlsx.' },
      },
      required: ['format'],
    },
  },
  {
    name: 'search_history',
    description: 'Search the user\'s browsing history by keyword.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Term to match against visited titles and URLs' },
        max_results: { type: 'number', default: 20 },
        since: { type: 'string', description: 'ISO date/timestamp lower bound' },
      },
      required: ['query'],
    },
  },
  {
    name: 'search_bookmarks',
    description: 'Search the user\'s bookmarks by keyword (title or URL).',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        max_results: { type: 'number', default: 20 },
      },
      required: ['query'],
    },
  },
  {
    name: 'list_bookmarks',
    description: 'List the user\'s bookmarks, flattened across all folders.',
    input_schema: {
      type: 'object',
      properties: {
        max_results: { type: 'number', default: 200 },
      },
    },
  },
  {
    name: 'download',
    description: 'Download a file from a URL via the browser download manager. For files you generated yourself, use create_file instead.',
    input_schema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'URL of the file to download' },
        filename: { type: 'string', description: 'Desired filename or relative path' },
        conflictAction: { type: 'string', enum: ['uniquify', 'overwrite', 'prompt'], default: 'uniquify' },
      },
      required: ['url'],
    },
  },
  {
    name: 'manage_cookies',
    description: 'Read or modify cookies (get, getAll, set, remove). Requires user confirmation for writes.',
    input_schema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['get', 'getAll', 'set', 'remove'] },
        url: { type: 'string' },
        domain: { type: 'string' },
        name: { type: 'string' },
        value: { type: 'string' },
        path: { type: 'string', default: '/' },
      },
      required: ['action'],
    },
  },
  {
    name: 'manage_tab',
    description:
      'Control browser tabs: list all open tabs, focus a tab (switch), navigate history ' +
      '(back / forward / reload), pin / unpin, duplicate, or mute / unmute. Call with action "list" first to get tab IDs.',
    input_schema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['list', 'switch', 'back', 'forward', 'reload', 'pin', 'unpin', 'duplicate', 'mute', 'unmute'],
        },
        tabId: { type: 'number', description: 'Required for every action except "list"; defaults to the active tab' },
        bypassCache: { type: 'boolean', description: 'Hard reload (action "reload" only)' },
      },
      required: ['action'],
    },
  },
  {
    name: 'ungroup_open_browser_tabs',
    description: 'Remove tabs from their tab group.',
    input_schema: {
      type: 'object',
      properties: {
        tab_ids: { type: 'array', items: { type: 'number' } },
      },
      required: ['tab_ids'],
    },
  },
  {
    name: 'list_tab_groups',
    description: 'List all tab groups with title, color, and member tab IDs.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'get_page_html',
    description: 'Get the raw outer HTML of a page (exact markup — attributes, inline scripts, hidden nodes). Use browser_read for a cleaned/structured view instead.',
    input_schema: {
      type: 'object',
      properties: {
        tabId: { type: 'number' },
        max_chars: { type: 'number', default: 200000 },
      },
    },
  },
  {
    name: 'get_selection',
    description: 'Return the text the user has currently highlighted on the active page (with HTML, URL, title). Empty when nothing is selected.',
    input_schema: {
      type: 'object',
      properties: { tabId: { type: 'number' } },
    },
  },
  {
    name: 'find_elements',
    description:
      'Find elements on the active page by visible text, ARIA role (+ optional name), or CSS selector. ' +
      'Returns each match with a CSS selector, bounding rect, and interactivity — use it to pick targets for browser_act.',
    input_schema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Visible text (case-insensitive substring)' },
        role: { type: 'string', description: 'ARIA role, e.g. "button", "link", "textbox"' },
        name: { type: 'string', description: 'Accessible name to narrow a role match' },
        selector: { type: 'string', description: 'CSS selector' },
        tabId: { type: 'number' },
        max_results: { type: 'number', default: 20 },
      },
    },
  },
  {
    name: 'search_web',
    description:
      'Search the public web and return ranked results (title, URL, snippet). ' +
      'Use for pages the user has not visited; follow up with browser_get_url_content or open_page.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        max_results: { type: 'number', default: 8 },
      },
      required: ['query'],
    },
  },
  {
    name: 'clear_browsing_data',
    description:
      'Clear browsing data (cache, cookies, history, downloads, form data, local storage). ' +
      'Destructive and irreversible — confirm with the user first. Scope it with `since` and `dataTypes`.',
    input_schema: {
      type: 'object',
      properties: {
        dataTypes: {
          type: 'array',
          items: { type: 'string', enum: ['cache', 'cookies', 'history', 'downloads', 'formData', 'localStorage', 'passwords'] },
        },
        since: { type: 'string', enum: ['hour', 'day', 'week', 'month', 'all'], default: 'hour' },
      },
    },
  },
  {
    name: 'manage_permissions',
    description: 'Check or request optional Chrome permissions at runtime (has | request | list).',
    input_schema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['has', 'request', 'list'] },
        permissions: { type: 'array', items: { type: 'string' } },
      },
      required: ['action'],
    },
  },
  {
    name: 'generate_image',
    description:
      'Generate an image from a text description with MiniMax image-01. Use whenever the user asks ' +
      'to draw / create / make / generate an image, picture, illustration, logo, icon, or wallpaper. ' +
      'Then embed it with the [[shot:N]] token (N from the result) on its own line.',
    input_schema: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Detailed description of the image (subject, style, lighting, composition).' },
        aspect_ratio: {
          type: 'string',
          enum: ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9'],
          default: '1:1',
        },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'voice_browser_control',
    description:
      'Hand a natural-language instruction to the browser-automation agent (navigate, click, ' +
      'fill forms, extract data). Use from a voice conversation when the user asks you to *do* ' +
      'something in the browser rather than answer a question.',
    input_schema: {
      type: 'object',
      properties: {
        instruction: { type: 'string', description: 'What the agent should do, in plain language.' },
        activeTabId: { type: 'number' },
      },
      required: ['instruction'],
    },
  },
  {
    name: 'manage_memories',
    description:
      'Manage long-term user memories that persist across conversations. Use "add" when the ' +
      'user asks you to remember something (preference, fact, name, habit). Use "list"/"search" ' +
      'to recall, "delete" when the user asks to forget.',
    input_schema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['add', 'list', 'search', 'delete'] },
        content: { type: 'string', description: 'Memory text (for action=add)' },
        tags: { type: 'array', items: { type: 'string' } },
        query: { type: 'string', description: 'Search text (for action=search)' },
        id: { type: 'string', description: 'Memory id (for action=delete)' },
        limit: { type: 'number' },
      },
      required: ['action'],
    },
  },
  {
    name: 'schedule_task',
    description:
      'Schedule a recurring agent task that runs on an interval (hourly/daily/weekly), ' +
      'list existing schedules, or cancel one. Use when the user asks for something to ' +
      'happen repeatedly — "every morning check my email", "weekly summarize this page".',
    input_schema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['create', 'list', 'cancel'] },
        prompt: { type: 'string', description: 'What the agent should do each run' },
        interval: { type: 'string', enum: ['hourly', 'daily', 'weekly'] },
        id: { type: 'string', description: 'Scheduled task id (for cancel)' },
      },
      required: ['action'],
    },
  },
  {
    name: 'ask_user',
    description:
      'Ask the user a clarifying question and wait for their answer. Use when the ' +
      'request is ambiguous, a choice affects the outcome, or you need information ' +
      'only the user has. The question appears in the side panel.',
    input_schema: {
      type: 'object',
      properties: {
        question: { type: 'string', description: 'The question to ask the user' },
        timeout_seconds: { type: 'number' },
      },
      required: ['question'],
    },
  },
  {
    name: 'tab_digest',
    description:
      'Digest stale idle tabs into a summary note and close them, or save/restore named ' +
      'session checkpoints of all open tabs. Use for "clean up my tabs", "save this session", ' +
      '"what were those tabs I left open".',
    input_schema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['scan', 'digest', 'save_checkpoint', 'restore_checkpoint', 'list'],
        },
        min_idle_hours: { type: 'number', description: 'Idle threshold in hours (default 24)' },
        close_tabs: { type: 'boolean', description: 'Close digested tabs (default true)' },
        name: { type: 'string', description: 'Checkpoint name (save_checkpoint)' },
        checkpoint_id: { type: 'string', description: 'Checkpoint id (restore_checkpoint)' },
      },
      required: ['action'],
    },
  },
  {
    name: 'monitor_page',
    description:
      'Watch a web page for content changes on an interval and notify the user when ' +
      'it changes. Use for "tell me when this page updates", price watchers, etc.',
    input_schema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['watch', 'unwatch', 'list'] },
        url: { type: 'string', description: 'Page URL to monitor (watch only)' },
        interval_minutes: { type: 'number', description: 'Check interval in minutes (min 30)' },
        id: { type: 'string', description: 'Monitor id to stop (unwatch only)' },
      },
      required: ['action'],
    },
  },
  {
    name: 'perplexify_page',
    description:
      'Rewrite the visible text of the current page in a simpler register ' +
      '(simple English, child-friendly, or Egyptian Arabic). action:"restore" undoes it. ' +
      'Use when the user asks to simplify or "perplexify" the page.',
    input_schema: {
      type: 'object',
      properties: {
        register: { type: 'string', enum: ['simple', 'child', 'egyptian'] },
        action: { type: 'string', enum: ['rewrite', 'restore'] },
        tabId: { type: 'number' },
      },
    },
  },
];

