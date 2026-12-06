// Popover injection and management for inline assistant

export interface SelectionRect {
  x: number;
  y: number;
  width?: number;
  height?: number;
  left?: number;
  top?: number;
}

export interface PopoverSkillAction {
  id: string;
  slug: string;
  name: string;
}

export interface ShowPopoverOptions {
  rect: SelectionRect;
  onAction: (action: string) => void | Promise<void>;
  /** Which action buttons to show — defaults to the standard four. */
  actions?: string[];
  /** Up to 4 inline-pinned skills shown as primary text buttons with Alt+Shift+1..4 shortcuts. */
  skillActions?: PopoverSkillAction[];
}

const ACTION_LABELS: Record<string, string> = {
  explain: 'Explain',
  summarize: 'Summarize',
  translate: 'Translate',
  ask: 'Ask ROVAI',
  define: 'Define',
  rewrite: 'Rewrite',
  replace: 'Replace',
  remember: 'Remember',
  youtube_summary: 'Summarize video',
  find_reviews: 'Reviews',
  skills_more: 'More',
};

const ACTION_ICONS: Record<string, string> = {
  explain: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
  summarize: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="16" y2="12"/><line x1="4" y1="18" x2="12" y2="18"/></svg>',
  translate: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>',
  ask: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  define: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
  rewrite: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
  replace: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/></svg>',
  remember: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
  youtube_summary: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>',
  find_reviews: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
  skills_more: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>',
};

const SPARK_ICON = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>';
const AXOLOTL_ICON = '<svg width="18" height="18" viewBox="0 0 64 64" fill="none"><path d="M19 20C14 16 11 12 10 8M16 25C11 23 8 21 6 18M16 31C11 31 8 30 6 28M45 20C50 16 53 12 54 8M48 25C53 23 56 21 58 18M48 31C53 31 56 30 58 28" stroke="#FF8A66" stroke-width="5.5" stroke-linecap="round"/><ellipse cx="32" cy="30" rx="18" ry="15" fill="#FF4F01"/><circle cx="28" cy="19" r="2" fill="#FEF6EC"/><circle cx="37" cy="18" r="1.4" fill="#FEF6EC"/><circle cx="20" cy="34" r="3.4" fill="#FF9E75"/><circle cx="44" cy="34" r="3.4" fill="#FF9E75"/><circle cx="23.5" cy="29" r="3" fill="#201515"/><circle cx="24.5" cy="27.8" r="1" fill="#FFFFFF"/><circle cx="40.5" cy="29" r="3" fill="#201515"/><circle cx="41.5" cy="27.8" r="1" fill="#FFFFFF"/><path d="M27 34.5C29 37 35 37 37 34.5" stroke="#201515" stroke-width="2.6" stroke-linecap="round"/></svg>';

export const POPOVER_HTML_TEMPLATE = `
<div id="rovai-inline-popover" class="hidden" dir="ltr">
  <div class="cc-inline-brand" aria-hidden="true">${AXOLOTL_ICON}</div>
  <div class="cc-inline-content">
    ${Object.entries(ACTION_LABELS)
      .map(
        ([a, l]) =>
          `<button type="button" data-action="${a}" title="${l}">${ACTION_ICONS[a] ?? ''}<span>${l}</span></button>`,
      )
      .join('\n    ')}
  </div>
</div>
`.trim();

let globalListenersAttached = false;

export function createPopover(): HTMLElement {
  const template = document.createElement('template');
  template.innerHTML = POPOVER_HTML_TEMPLATE;
  const element = template.content.firstElementChild as HTMLElement;
  element.hidden = true;
  element.style.display = 'none';
  // Prevent pointerdown/mousedown on popover buttons from collapsing the page's text selection
  // before click fires (which would otherwise trigger selectionchange -> hidePopover).
  element.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
  });
  element.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  return element;
}

export interface InlineResultCardOptions {
  rect: SelectionRect;
  title: string;
  loading?: boolean;
  text?: string;
  error?: string;
}

const RESULT_CARD_ID = 'rovai-inline-result';

export function hideInlineResultCard(): void {
  document.getElementById(RESULT_CARD_ID)?.remove();
}

export function showInlineResultCard(opts: InlineResultCardOptions): HTMLElement {
  let card = document.getElementById(RESULT_CARD_ID) as HTMLElement | null;
  if (!card) {
    card = document.createElement('div');
    card.id = RESULT_CARD_ID;
    card.addEventListener('mousedown', (e) => e.stopPropagation());
    card.addEventListener('mouseup', (e) => e.stopPropagation());
    card.addEventListener('click', (e) => e.stopPropagation());
    (document.body || document.documentElement).appendChild(card);

    const scrollX = window.scrollX || window.pageXOffset || 0;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const x = (opts.rect.left ?? opts.rect.x ?? 0) + scrollX;
    const y = (opts.rect.top ?? opts.rect.y ?? 0) + scrollY;
    const viewportWidth = window.innerWidth || 1024;
    const cardWidth = Math.min(420, Math.max(280, viewportWidth - 24));
    const clampedLeft = Math.min(Math.max(12, x), Math.max(12, scrollX + viewportWidth - cardWidth - 12));
    card.style.left = `${clampedLeft}px`;
    card.style.top = `${Math.max(12, y + (opts.rect.height ?? 20) + 10)}px`;
    card.style.width = `${cardWidth}px`;
  }

  card.innerHTML = '';

  const head = document.createElement('div');
  head.className = 'rovai-inline-result-head';
  const titleEl = document.createElement('span');
  titleEl.className = 'rovai-inline-result-title';
  titleEl.textContent = `ROVAI · ${opts.title}`;

  const actions = document.createElement('div');
  actions.className = 'rovai-inline-result-actions';

  if (opts.text && !opts.loading) {
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'rovai-inline-result-btn';
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', () => {
      void navigator.clipboard?.writeText(opts.text || '').catch(() => {});
      copyBtn.textContent = 'Copied';
      setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 1500);
    });
    actions.appendChild(copyBtn);
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'rovai-inline-result-btn';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.textContent = '×';
  closeBtn.addEventListener('click', () => hideInlineResultCard());
  actions.appendChild(closeBtn);

  head.append(titleEl, actions);

  const body = document.createElement('div');
  body.className = 'rovai-inline-result-body';
  body.setAttribute('dir', 'auto');
  if (opts.loading) {
    body.classList.add('is-loading');
    body.textContent = 'Thinking…';
  } else if (opts.error) {
    body.classList.add('is-error');
    body.textContent = opts.error;
  } else {
    body.textContent = opts.text || '';
  }

  card.append(head, body);
  return card;
}

function attachGlobalDismissListeners() {
  if (globalListenersAttached || typeof window === 'undefined') return;

  // Dismiss on click outside
  document.addEventListener(
    'mousedown',
    (e) => {
      const popover = document.getElementById('rovai-inline-popover');
      if (popover && !popover.classList.contains('hidden')) {
        const target = e.target as Node | null;
        if (target && !popover.contains(target)) {
          hidePopover();
        }
      }
    },
    true,
  );

  // Dismiss on Escape key
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' || e.key === 'Esc') {
      hidePopover();
      try {
        window.getSelection()?.removeAllRanges();
      } catch {
        /* ignore */
      }
    }
  };
  document.addEventListener('keydown', onKey, true);
  window.addEventListener('keydown', onKey, true);

  // Dismiss on page scroll
  window.addEventListener(
    'scroll',
    () => {
      const popover = document.getElementById('rovai-inline-popover');
      if (popover && !popover.classList.contains('hidden')) {
        hidePopover();
      }
    },
    { passive: true },
  );

  globalListenersAttached = true;
}

export function showPopover({ rect, onAction, actions, skillActions }: ShowPopoverOptions): HTMLElement {
  let popover = document.getElementById('rovai-inline-popover') as HTMLElement | null;
  if (!popover) {
    popover = createPopover();
    document.body.appendChild(popover);
  }

  attachGlobalDismissListeners();

  popover.classList.remove('hidden');
  popover.hidden = false;
  popover.style.display = '';

  // Compute position relative to page scroll, flipping below selection if near top edge
  const scrollX = window.scrollX || window.pageXOffset || 0;
  const scrollY = window.scrollY || window.pageYOffset || 0;
  const selLeft = (rect.left ?? rect.x ?? 0) + scrollX;
  const selWidth = rect.width ?? 0;
  const y = (rect.top ?? rect.y ?? 0) + scrollY;
  const viewportWidth = window.innerWidth || 1024;
  popover.setAttribute('dir', 'ltr');

  // Render dynamic inline-pinned skill buttons ahead of standard actions if provided.
  // Reuse existing buttons when the skill list is unchanged so a debounced
  // selectionchange/USER_SELECTION_CAPTURED never destroys a button mid-click.
  const contentEl = popover.querySelector<HTMLElement>('.cc-inline-content') ?? popover;
  const nextSkills = (skillActions ?? []).slice(0, 4);
  const existingSkillBtns = Array.from(contentEl.querySelectorAll<HTMLButtonElement>('.cc-inline-skill-btn'));
  const sameSkills =
    existingSkillBtns.length === nextSkills.length &&
    existingSkillBtns.every((btn, idx) => btn.dataset.action === `skill:${nextSkills[idx].id}`);

  if (sameSkills) {
    existingSkillBtns.forEach((btn, idx) => {
      const sk = nextSkills[idx];
      btn.onclick = (e) => {
        e.stopPropagation();
        e.preventDefault();
        onAction(`skill:${sk.id}`);
      };
    });
  } else {
    existingSkillBtns.forEach((n) => n.remove());
    if (nextSkills.length > 0) {
      const firstStd = contentEl.firstElementChild;
      nextSkills.forEach((sk, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cc-inline-skill-btn';
        btn.dataset.action = `skill:${sk.id}`;
        btn.title = `${sk.name} (Alt+Shift+${idx + 1})`;
        const iconSvg = ACTION_ICONS[sk.slug] ?? SPARK_ICON;
        btn.innerHTML = `${iconSvg}<span></span>`;
        btn.querySelector('span')!.textContent = sk.name;
        btn.onclick = (e) => {
          e.stopPropagation();
          e.preventDefault();
          onAction(`skill:${sk.id}`);
        };
        if (firstStd) contentEl.insertBefore(btn, firstStd);
        else contentEl.appendChild(btn);
      });
    }
  }

  // Attach click handlers to action buttons; hide ones not in `actions`.
  const wanted = actions ? new Set(actions) : null;
  popover.querySelectorAll<HTMLButtonElement>('button[data-action]:not(.cc-inline-skill-btn)').forEach((btn) => {
    const a = btn.dataset.action ?? '';
    const hideBtn = Boolean(wanted && !wanted.has(a));
    btn.hidden = hideBtn;
    btn.style.display = hideBtn ? 'none' : '';
    btn.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      const action = btn.dataset.action;
      if (action) {
        onAction(action);
      }
    };
  });

  // Measure actual rendered popover width/height AFTER populating buttons so it
  // centers cleanly over the selection and never clips off the viewport edges.
  const popRect = popover.getBoundingClientRect();
  const popW = popRect.width > 0 ? popRect.width : 360;
  const popH = popRect.height > 0 ? popRect.height : 44;
  const idealLeft = selLeft + selWidth / 2 - popW / 2;
  const minLeft = scrollX + 10;
  const maxLeft = Math.max(minLeft, scrollX + viewportWidth - popW - 10);
  const clampedLeft = Math.min(Math.max(minLeft, idealLeft), maxLeft);
  const aboveTop = y - popH - 10;
  const popoverTop = aboveTop >= scrollY + 10 ? aboveTop : y + (rect.height ?? 20) + 10;
  popover.style.left = `${Math.round(clampedLeft)}px`;
  popover.style.top = `${Math.round(Math.max(8, popoverTop))}px`;

  if (typeof window !== 'undefined') {
    const prevKey = (popover as unknown as { __skillShortcut?: (e: KeyboardEvent) => void }).__skillShortcut;
    if (prevKey) window.removeEventListener('keydown', prevKey, true);
    if (skillActions && skillActions.length > 0) {
      const shortcutHandler = (e: KeyboardEvent) => {
        if (!popover || popover.classList.contains('hidden')) return;
        if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return;
        const m = e.code?.match(/^Digit([1-4])$/);
        const num = m ? Number(m[1]) : e.key >= '1' && e.key <= '4' ? Number(e.key) : 0;
        const targetSkill = num > 0 ? skillActions[num - 1] : undefined;
        if (!targetSkill) return;
        e.preventDefault();
        e.stopPropagation();
        onAction(`skill:${targetSkill.id}`);
      };
      (popover as unknown as { __skillShortcut?: (e: KeyboardEvent) => void }).__skillShortcut = shortcutHandler;
      window.addEventListener('keydown', shortcutHandler, true);
    }
  }

  return popover;
}

export function hidePopover(): void {
  const popover = document.getElementById('rovai-inline-popover');
  if (popover) {
    popover.classList.add('hidden');
    popover.hidden = true;
    popover.style.display = 'none';
  }
}
