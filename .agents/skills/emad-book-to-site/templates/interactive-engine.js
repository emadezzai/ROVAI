/* ==========================================================================
   Emad Web Explainer — Two-Way Interactive Learning Engine
   Powers:
   1. SPA / Multi-Page Navigation, Search & Progress Tracker (localStorage)
   2. Progressive Block-by-Block Code Builder ("بناء المشروع طوبة طوبة")
   3. Live Browser Code Sandbox (Python via Pyodide + HTML/CSS/JS/Vue Preview)
   4. Two-Way Concept Simulators & State Switchers ("حول الفكرة لتفاعل")
   5. Interactive Self-Check Quizzes & Flashcards
   6. Foreign Language Pronunciation (Web Speech API: EN / DE / FR)
   7. Persistent Text Highlights (Arabic / English)
   8. Mermaid.js Warm Theme Diagram Renderer
   9. Image Lightbox (click any content image to view it enlarged)
   ========================================================================== */

(function () {
  'use strict';

  const PROJECT_ID = document.body.dataset.projectId || window.location.pathname;
  const STORAGE_KEY = 'emad_web_explainer_' + PROJECT_ID;
  const STATE_API = '/api/state?key=' + encodeURIComponent(PROJECT_ID);
  let cachedState = null;

  function normalizeState(raw) {
    const state = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    if (!state.completed || typeof state.completed !== 'object' || Array.isArray(state.completed)) state.completed = {};
    return state;
  }

  function loadState() {
    if (cachedState) return cachedState;
    try {
      cachedState = normalizeState(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'));
    } catch (_) {
      cachedState = { completed: {} };
    }
    return cachedState;
  }

  function mergeState(local, remote) {
    const merged = normalizeState(Object.assign({}, local, remote));
    merged.completed = Object.assign({}, local.completed, remote.completed);
    const seen = new Set();
    merged.highlights = validReaderHighlights(merged.highlights)
      .concat(validReaderHighlights(local.highlights))
      .filter((h) => {
        const k = [h.page, h.quote, h.prefix, h.suffix, h.color].join('');
        return seen.has(k) ? false : (seen.add(k), true);
      });
    return merged;
  }

  function persistRemote(state) {
    fetch(STATE_API, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state),
    }).catch(() => {});
  }

  function saveState(state) {
    persistRemote(state);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (error) {
      if (['QuotaExceededError', 'NS_ERROR_DOM_QUOTA_REACHED', 'SecurityError'].includes(error.name)) return false;
      throw error;
    }
  }

  /* Server memory wins over this browser's localStorage; local-only progress migrates up. */
  function hydrateState() {
    return fetch(STATE_API)
      .then((r) => (r.ok ? r.json() : null))
      .then((remote) => {
        if (!remote || typeof remote !== 'object') return;
        const merged = mergeState(loadState(), remote);
        cachedState = merged;
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(merged)); } catch (_) {}
        if (JSON.stringify(merged) !== JSON.stringify(normalizeState(remote))) persistRemote(merged);
      })
      .catch(() => {});
  }

  /* Persistent reader highlights */
  const HIGHLIGHT_COLORS = ['yellow', 'blue', 'red'];
  const HIGHLIGHT_CONTEXT_LENGTH = 40;

  function validReaderHighlights(highlights) {
    if (!Array.isArray(highlights)) return [];
    return highlights.filter((highlight) => (
      highlight && typeof highlight.page === 'string' &&
      typeof highlight.quote === 'string' && highlight.quote &&
      typeof highlight.prefix === 'string' && typeof highlight.suffix === 'string' &&
      HIGHLIGHT_COLORS.includes(highlight.color)
    ));
  }

  function highlightTextNodes(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        return parent && parent.closest('button, input, textarea, select, option, script, style, svg')
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT;
      },
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    return nodes;
  }

  function highlightText(nodes) {
    return nodes.map((node) => node.nodeValue).join('');
  }

  function selectionOffsets(range, nodes) {
    const startNode = nodes.indexOf(range.startContainer);
    const endNode = nodes.indexOf(range.endContainer);
    if (startNode < 0 || endNode < startNode) return null;
    let start = range.startOffset;
    let end = range.endOffset;
    for (let i = 0; i < startNode; i += 1) start += nodes[i].length;
    for (let i = 0; i < endNode; i += 1) end += nodes[i].length;
    const quote = highlightText(nodes).slice(start, end);
    return quote && quote === range.toString() ? { start, end, quote } : null;
  }

  function readerPointAt(offset, nodes, side) {
    let position = 0;
    for (let i = 0; i < nodes.length; i += 1) {
      const next = position + nodes[i].length;
      if (offset < next || (side === 'end' && offset === next) || i === nodes.length - 1) {
        return { node: nodes[i], offset: Math.min(offset - position, nodes[i].length) };
      }
      position = next;
    }
    return null;
  }

  function readerRangeAt(start, end, nodes) {
    if (!nodes.length) return null;
    const startPoint = readerPointAt(start, nodes, 'start');
    const endPoint = readerPointAt(end, nodes, 'end');
    if (!startPoint || !endPoint) return null;
    const range = document.createRange();
    range.setStart(startPoint.node, startPoint.offset);
    range.setEnd(endPoint.node, endPoint.offset);
    return range;
  }

  function readerAnchor({ start, end, nodes, page, color }) {
    const text = highlightText(nodes);
    if (start >= end) return null;
    return {
      page,
      quote: text.slice(start, end),
      prefix: text.slice(Math.max(0, start - HIGHLIGHT_CONTEXT_LENGTH), start),
      suffix: text.slice(end, end + HIGHLIGHT_CONTEXT_LENGTH),
      color,
    };
  }

  function commonSuffixLength(a, b) {
    let i = 0;
    while (i < a.length && i < b.length && a[a.length - i - 1] === b[b.length - i - 1]) i += 1;
    return i;
  }

  function commonPrefixLength(a, b) {
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
    return i;
  }

  function anchorContextScore(anchor, text, start) {
    const quoteEnd = start + anchor.quote.length;
    const prefix = text.slice(Math.max(0, start - anchor.prefix.length), start);
    const suffix = text.slice(quoteEnd, quoteEnd + anchor.suffix.length);
    return commonSuffixLength(anchor.prefix, prefix) + commonPrefixLength(anchor.suffix, suffix);
  }

  function resolveReaderAnchor(anchor, nodes) {
    if (!anchor || !anchor.quote) return null;
    const text = highlightText(nodes);
    let best = null;
    let bestScore = -1;
    for (let start = text.indexOf(anchor.quote); start >= 0; start = text.indexOf(anchor.quote, start + 1)) {
      const score = anchorContextScore(anchor, text, start);
      if (score > bestScore) {
        best = { start, end: start + anchor.quote.length };
        bestScore = score;
      }
    }
    return best;
  }

  function unwrapReaderHighlights(root) {
    root.querySelectorAll('.reader-highlight').forEach((span) => {
      const parent = span.parentNode;
      while (span.firstChild) parent.insertBefore(span.firstChild, span);
      parent.removeChild(span);
    });
  }

  function wrapReaderRange(root, range, color) {
    const nodes = highlightTextNodes(root).filter((node) => range.intersectsNode(node)).reverse();
    nodes.forEach((node) => {
      const start = node === range.startContainer ? range.startOffset : 0;
      const end = node === range.endContainer ? range.endOffset : node.length;
      if (start >= end) return;
      if (end < node.length) node.splitText(end);
      const selected = start ? node.splitText(start) : node;
      const mark = document.createElement('span');
      mark.className = `reader-highlight reader-highlight-${color}`;
      selected.parentNode.replaceChild(mark, selected);
      mark.appendChild(selected);
    });
  }

  function renderReaderHighlights(root, highlights, page) {
    unwrapReaderHighlights(root);
    const nodes = highlightTextNodes(root);
    const matches = highlights
      .filter((highlight) => highlight.page === page && HIGHLIGHT_COLORS.includes(highlight.color))
      .map((highlight) => ({ highlight, offsets: resolveReaderAnchor(highlight, nodes) }))
      .filter((match) => match.offsets)
      .sort((a, b) => b.offsets.start - a.offsets.start);
    matches.forEach(({ highlight, offsets }) => {
      const range = readerRangeAt(offsets.start, offsets.end, highlightTextNodes(root));
      if (range) wrapReaderRange(root, range, highlight.color);
    });
  }

  function highlightOverlaps(highlights, page, selection, nodes) {
    return highlights.some((highlight) => {
      if (highlight.page !== page) return false;
      const existing = resolveReaderAnchor(highlight, nodes);
      return existing && existing.start < selection.end && existing.end > selection.start;
    });
  }

  function unselectedHighlightParts({ highlight, existing, selection, nodes, page }) {
    const parts = [];
    if (existing.start < selection.start) {
      const left = readerAnchor({
        start: existing.start, end: selection.start, nodes, page, color: highlight.color,
      });
      if (left) parts.push(left);
    }
    if (existing.end > selection.end) {
      const right = readerAnchor({
        start: selection.end, end: existing.end, nodes, page, color: highlight.color,
      });
      if (right) parts.push(right);
    }
    return parts;
  }

  function replaceOverlappingHighlights(highlights, { page, selection, nodes, color }) {
    const next = [];
    highlights.forEach((highlight) => {
      const existing = highlight.page === page ? resolveReaderAnchor(highlight, nodes) : null;
      if (!existing || existing.end <= selection.start || existing.start >= selection.end) {
        next.push(highlight);
      } else {
        next.push(...unselectedHighlightParts({ highlight, existing, selection, nodes, page }));
      }
    });
    if (color) {
      const added = readerAnchor({ ...selection, nodes, page, color });
      if (added) next.push(added);
    }
    return next;
  }

  function saveReaderHighlight({ state, page, range, color, root }) {
    const nodes = highlightTextNodes(root);
    const selection = selectionOffsets(range, nodes);
    if (!selection) return false;
    const previous = state.highlights;
    state.highlights = replaceOverlappingHighlights(state.highlights, { page, selection, nodes, color });
    if (!saveState(state)) {
      state.highlights = previous;
      return false;
    }
    renderReaderHighlights(root, state.highlights, page);
    window.getSelection()?.removeAllRanges();
    return true;
  }

  function createHighlightToolbar() {
    const toolbar = document.createElement('div');
    toolbar.className = 'reader-highlight-toolbar';
    toolbar.setAttribute('role', 'toolbar');
    toolbar.setAttribute('aria-label', 'أدوات تظليل النص');
    toolbar.hidden = true;
    toolbar.innerHTML = `
      <span class="reader-highlight-label">لون التظليل</span>
      <button type="button" data-highlight-color="yellow" aria-label="تظليل بالأصفر" title="أصفر">أصفر</button>
      <button type="button" data-highlight-color="blue" aria-label="تظليل بالأزرق" title="أزرق">أزرق</button>
      <button type="button" data-highlight-color="red" aria-label="تظليل بالأحمر" title="أحمر">أحمر</button>
      <button type="button" class="reader-highlight-clear" aria-label="إزالة التظليل عن التحديد">إزالة</button>
      <span class="reader-highlight-status" role="status" aria-live="polite"></span>
    `;
    document.body.appendChild(toolbar);
    return toolbar;
  }

  function positionHighlightToolbar(toolbar, range) {
    const rect = range.getBoundingClientRect();
    const width = toolbar.offsetWidth;
    const left = Math.max(8, Math.min(window.innerWidth - width - 8, rect.left + rect.width / 2 - width / 2));
    const top = rect.top > toolbar.offsetHeight + 12
      ? rect.top - toolbar.offsetHeight - 8
      : rect.bottom + 8;
    toolbar.style.left = `${left}px`;
    toolbar.style.top = `${Math.max(8, top)}px`;
  }

  function showHighlightToolbar({ root, toolbar, range, highlights, page }) {
    const nodes = highlightTextNodes(root);
    const selection = selectionOffsets(range, nodes);
    if (!selection) return false;
    toolbar.hidden = false;
    toolbar.querySelector('.reader-highlight-status').textContent = '';
    toolbar.querySelector('.reader-highlight-clear').disabled = !highlightOverlaps(
      highlights,
      page,
      selection,
      nodes,
    );
    positionHighlightToolbar(toolbar, range);
    return true;
  }

  function captureReaderSelection(root, toolbar, highlights, page) {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) {
      if (!toolbar.contains(document.activeElement)) toolbar.hidden = true;
      return null;
    }
    const range = selection.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer) || !showHighlightToolbar({
      root, toolbar, range, highlights, page,
    })) {
      toolbar.hidden = true;
      return null;
    }
    return range.cloneRange();
  }

  function commitReaderHighlight({ state, page, range, color, root, toolbar }) {
    const status = toolbar.querySelector('.reader-highlight-status');
    if (!saveReaderHighlight({ state, page, range, color, root })) {
      status.textContent = 'الحفظ مش متاح في المتصفح';
      return false;
    }
    toolbar.hidden = true;
    status.textContent = '';
    return true;
  }

  function initTextHighlights() {
    const root = document.querySelector('.main-stage');
    if (!root || !root.querySelector('.book-section')) return;
    const state = loadState();
    state.highlights = validReaderHighlights(state.highlights);
    const toolbar = createHighlightToolbar();
    bindHighlightToolbar(root, toolbar, state, window.location.pathname);
    renderReaderHighlights(root, state.highlights, window.location.pathname);
  }

  function bindHighlightToolbar(root, toolbar, state, page) {
    let activeRange = null;
    bindHighlightButtons(toolbar, (color) => {
      if (!activeRange) return;
      if (commitReaderHighlight({ state, page, range: activeRange, color, root, toolbar })) activeRange = null;
    });
    document.addEventListener('selectionchange', () => {
      const nextRange = captureReaderSelection(root, toolbar, state.highlights, page);
      if (nextRange) activeRange = nextRange;
      else if (toolbar.hidden) activeRange = null;
    });
    window.addEventListener('resize', () => {
      if (activeRange && !toolbar.hidden) positionHighlightToolbar(toolbar, activeRange);
    });
  }

  function bindHighlightButtons(toolbar, applyColor) {
    toolbar.querySelectorAll('[data-highlight-color]').forEach((button) => {
      button.addEventListener('pointerdown', (event) => event.preventDefault());
      button.addEventListener('click', () => applyColor(button.dataset.highlightColor));
    });
    const clearButton = toolbar.querySelector('.reader-highlight-clear');
    clearButton.addEventListener('pointerdown', (event) => event.preventDefault());
    clearButton.addEventListener('click', () => applyColor(null));
  }

  /* ------------------------------------------------------------------------
     1. Progress Bar, Completion Checkboxes & Sidebar Search / SPA Tabs
     ------------------------------------------------------------------------ */
  function initNavigationAndProgress() {
    const state = loadState();
    const checkboxes = document.querySelectorAll('[data-complete-id]');
    const progressFill = document.querySelector('.progress-fill');
    const progressLabel = document.querySelector('.progress-label');

    function updateProgressUI() {
      const total = checkboxes.length;
      if (!total) return;
      let done = 0;
      checkboxes.forEach((cb) => {
        const id = cb.dataset.completeId;
        const isDone = Boolean(state.completed[id]);
        if (cb.type === 'checkbox') cb.checked = isDone;
        cb.classList.toggle('is-completed', isDone);
        if (isDone) done += 1;
      });
      const pct = Math.round((done / total) * 100);
      if (progressFill) progressFill.style.width = pct + '%';
      if (progressLabel) progressLabel.textContent = `التقدم: ${pct}% (${done}/${total})`;
    }

    checkboxes.forEach((cb) => {
      cb.addEventListener('change', () => {
        const id = cb.dataset.completeId;
        state.completed[id] = cb.type === 'checkbox' ? cb.checked : !state.completed[id];
        saveState(state);
        updateProgressUI();
      });
    });

    updateProgressUI();

    // SPA Section Switching (when [data-tab-target] is used)
    const navItems = document.querySelectorAll('[data-tab-target]');
    const tabPanes = document.querySelectorAll('[data-tab-pane]');
    if (navItems.length && tabPanes.length) {
      navItems.forEach((item) => {
        item.addEventListener('click', (e) => {
          e.preventDefault();
          const target = item.dataset.tabTarget;
          navItems.forEach((n) => n.classList.toggle('active', n === item));
          tabPanes.forEach((pane) => {
            pane.style.display = pane.dataset.tabPane === target ? 'block' : 'none';
          });
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      });
    }

    // Sidebar Live Filter
    const searchInput = document.querySelector('.sidebar-search');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        const q = searchInput.value.trim().toLowerCase();
        document.querySelectorAll('.nav-list .nav-item').forEach((item) => {
          const text = item.textContent.toLowerCase();
          item.style.display = !q || text.includes(q) ? '' : 'none';
        });
      });
    }
  }

  /* ------------------------------------------------------------------------
     2. Progressive Block-by-Block Code Builder ("بناء المشروع طوبة طوبة")
     ------------------------------------------------------------------------ */
  function initCodeBuilders() {
    document.querySelectorAll('.code-builder').forEach((builder) => {
      let blocksData = [];
      const dataScript = builder.querySelector('script.builder-data');
      if (dataScript) {
        try {
          blocksData = JSON.parse(dataScript.textContent);
        } catch (err) {
          console.error('Invalid builder-data JSON:', err);
        }
      }
      if (!blocksData.length) return;

      let currentIndex = 0;
      let currentSubtab = 'why-how'; // 'why-how' | 'alternative' | 'assembled'

      const stepperEl = builder.querySelector('.block-stepper');
      const explainEl = builder.querySelector('.builder-explanation-content');
      const codePre = builder.querySelector('.builder-code-pre');
      const codeTitle = builder.querySelector('.builder-code-title');
      const prevBtn = builder.querySelector('[data-builder-prev]');
      const nextBtn = builder.querySelector('[data-builder-next]');
      const copyBtn = builder.querySelector('[data-builder-copy]');
      const subtabBtns = builder.querySelectorAll('.builder-subtab');

      function escapeHtml(str) {
        return String(str)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');
      }

      function render() {
        const block = blocksData[currentIndex];

        // 1. Render Stepper Buttons
        if (stepperEl) {
          stepperEl.innerHTML = '';
          blocksData.forEach((b, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className =
              'block-step-btn' +
              (idx === currentIndex ? ' active' : idx < currentIndex ? ' completed' : '');
            btn.textContent = `طوبة ${idx + 1}: ${b.title}`;
            btn.addEventListener('click', () => {
              currentIndex = idx;
              render();
            });
            stepperEl.appendChild(btn);
          });
        }

        // 2. Render Subtab Active State
        subtabBtns.forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.subtab === currentSubtab);
        });

        // 3. Render Explanation Content
        if (explainEl) {
          if (currentSubtab === 'why-how') {
            explainEl.innerHTML = `
              <div class="callout center-meaning" style="margin-top:0">
                <div class="callout-title">🎯 ليه الطوبة دي موجودة؟ (الهدف من الآخر)</div>
                <p>${block.why}</p>
              </div>
              <div style="margin-top:0.75rem">
                <h4 style="font-weight:800;margin-bottom:0.5rem">⚙️ إزاي بتشتغل خطوة بخطوة؟</h4>
                <ul class="chunk-list">
                  ${(block.steps || [])
                    .map(
                      (s, i) =>
                        `<li><span class="chunk-num">${i + 1}</span><div>${s}</div></li>`
                    )
                    .join('')}
                </ul>
              </div>
            `;
          } else if (currentSubtab === 'alternative') {
            explainEl.innerHTML = `
              <div class="callout warning" style="margin-top:0">
                <div class="callout-title">🔄 لو معملناش كده، كان إيه البديل؟ وليه اخترنا الحل ده؟</div>
                <p>${block.alternative || 'البديل التقليدي كان هيخلي الكود أصعب في الصيانة وأبطأ في التنفيذ.'}</p>
              </div>
            `;
          } else if (currentSubtab === 'assembled') {
            explainEl.innerHTML = `
              <div class="callout pro-tip" style="margin-top:0">
                <div class="callout-title">🧱 تجميع المشروع لحد الطوبة رقم ${currentIndex + 1} من ${blocksData.length}</div>
                <p>على الشمال دلوقتي شايف كل الطوب اللي بنيناه من أول طوبة 1 لحد طوبة ${currentIndex + 1} متجمعين فوق بعض. السطور المنورة بالبرتقالي هي الطوبة الجديدة اللي ضفناها في الخطوة دي!</p>
              </div>
            `;
          }
        }

        // 4. Render Code Pane (Cumulative Assembly with Highlight on Current Block)
        if (codeTitle) {
          codeTitle.textContent = `Block ${currentIndex + 1}/${blocksData.length} — ${block.file || 'project.py'}`;
        }
        if (codePre) {
          if (currentSubtab === 'assembled') {
            const parts = blocksData.slice(0, currentIndex + 1).map((b, idx) => {
              const escaped = escapeHtml(b.code.trim());
              if (idx === currentIndex) {
                return `<span class="code-line-new"># --- [طوبة ${idx + 1}: ${escapeHtml(b.title)}] ---\n${escaped}</span>`;
              }
              return `<span class="code-line-dim"># --- [طوبة ${idx + 1}: ${escapeHtml(b.title)}] ---\n${escaped}</span>`;
            });
            codePre.innerHTML = parts.join('\n\n');
          } else {
            codePre.innerHTML = `<span class="code-line-new">${escapeHtml(block.code.trim())}</span>`;
          }
        }

        if (prevBtn) prevBtn.disabled = currentIndex === 0;
        if (nextBtn) {
          nextBtn.textContent =
            currentIndex === blocksData.length - 1
              ? '🎉 شوفت المشروع كامل متجمع'
              : `الطوبة الجاية (${currentIndex + 2}/${blocksData.length}) ←`;
        }
      }

      subtabBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          currentSubtab = btn.dataset.subtab;
          render();
        });
      });

      if (prevBtn) {
        prevBtn.addEventListener('click', () => {
          if (currentIndex > 0) {
            currentIndex -= 1;
            render();
          }
        });
      }

      if (nextBtn) {
        nextBtn.addEventListener('click', () => {
          if (currentIndex < blocksData.length - 1) {
            currentIndex += 1;
            render();
          } else {
            currentSubtab = 'assembled';
            render();
          }
        });
      }

      if (copyBtn) {
        copyBtn.addEventListener('click', () => {
          const fullCode = blocksData.map((b) => b.code.trim()).join('\n\n');
          navigator.clipboard.writeText(fullCode).then(() => {
            const orig = copyBtn.textContent;
            copyBtn.textContent = '✅ اتنسخ الكود كامل!';
            setTimeout(() => {
              copyBtn.textContent = orig;
            }, 1800);
          });
        });
      }

      render();
    });
  }

  /* ------------------------------------------------------------------------
     3. Live Browser Code Sandbox (HTML/CSS/JS/Vue Iframe + Pyodide Python)
     ------------------------------------------------------------------------ */
  let pyodidePromise = null;
  function loadPyodideRuntime() {
    if (pyodidePromise) return pyodidePromise;
    pyodidePromise = new Promise((resolve, reject) => {
      if (window.loadPyodide) {
        window.loadPyodide().then(resolve).catch(reject);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/pyodide/v0.26.2/full/pyodide.js';
      script.onload = () => {
        window.loadPyodide().then(resolve).catch(reject);
      };
      script.onerror = () => reject(new Error('تعذر تحميل Pyodide (تأكد من الاتصال بالإنترنت لتشغيل Python مباشرة)'));
      document.head.appendChild(script);
    });
    return pyodidePromise;
  }

  function initLiveRunners() {
    document.querySelectorAll('.live-runner').forEach((runner) => {
      const lang = (runner.dataset.lang || 'html').toLowerCase();
      const editor = runner.querySelector('.live-editor');
      const runBtn = runner.querySelector('[data-run-code]');
      const resetBtn = runner.querySelector('[data-reset-code]');
      const outputPane = runner.querySelector('.live-output-pane');
      const previewIframe = runner.querySelector('.live-preview-iframe');
      const initialCode = editor ? editor.value : '';

      async function execute() {
        if (!editor) return;
        const code = editor.value;

        if (lang === 'html' || lang === 'vue' || lang === 'css' || lang === 'dom') {
          if (previewIframe) {
            previewIframe.srcdoc = code;
          }
          return;
        }

        if (lang === 'js' || lang === 'javascript') {
          if (!outputPane) return;
          const logs = [];
          const customConsole = {
            log: (...args) => logs.push(args.map((a) => (typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a))).join(' ')),
            error: (...args) => logs.push('❌ ' + args.join(' ')),
            warn: (...args) => logs.push('⚠️ ' + args.join(' ')),
          };
          try {
            const fn = new Function('console', code);
            const ret = fn(customConsole);
            if (ret !== undefined) logs.push('=> ' + String(ret));
            outputPane.textContent = logs.join('\n') || '✅ تم التنفيذ بنجاح (بدون مخرجات طباعة)';
          } catch (err) {
            outputPane.textContent = '❌ خطأ أثناء التنفيذ:\n' + err.message;
          }
          return;
        }

        if (lang === 'python' || lang === 'py') {
          if (!outputPane) return;
          outputPane.textContent = '⏳ جاري تشغيل مفسر Python جوة المتصفح...';
          try {
            const pyodide = await loadPyodideRuntime();
            let stdout = '';
            pyodide.setStdout({ batched: (msg) => { stdout += msg + '\n'; } });
            pyodide.setStderr({ batched: (msg) => { stdout += '❌ ' + msg + '\n'; } });
            await pyodide.runPythonAsync(code);
            outputPane.textContent = stdout.trim() || '✅ الكود اشتغل تمام!';
          } catch (err) {
            const fallback = runner.dataset.fallbackOutput;
            if (fallback && err.message.includes('Pyodide')) {
              outputPane.textContent = fallback + '\n\n(ملاحظة: ده الناتج المتوقع، ولما يشتغل الإنترنت تقدر تعدل وتشغل Pyodide لايف!)';
            } else {
              outputPane.textContent = '❌ خطأ في كود Python:\n' + err.message;
            }
          }
        }
      }

      if (runBtn) runBtn.addEventListener('click', execute);
      if (resetBtn && editor) {
        resetBtn.addEventListener('click', () => {
          editor.value = initialCode;
          execute();
        });
      }

      // Auto-run HTML/CSS/Vue/JS previews on load
      if (lang === 'html' || lang === 'vue' || lang === 'css' || lang === 'js' || lang === 'javascript') {
        execute();
      }
    });
  }

  /* ------------------------------------------------------------------------
     4. Two-Way Concept Simulators ("حول الفكرة لتفاعل")
     ------------------------------------------------------------------------ */
  function initConceptSimulators() {
    document.querySelectorAll('[data-simulator]').forEach((sim) => {
      const buttons = sim.querySelectorAll('[data-sim-state]');
      const views = sim.querySelectorAll('[data-sim-view]');
      buttons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = btn.dataset.simState;
          buttons.forEach((b) => b.classList.toggle('active', b === btn));
          views.forEach((v) => {
            v.style.display = v.dataset.simView === target ? 'block' : 'none';
          });
        });
      });
    });
  }

  /* ------------------------------------------------------------------------
     5. Interactive Quizzes & Self-Checks (أسئلة وإجابات فورية)
     ------------------------------------------------------------------------ */
  function initQuizzes() {
    document.querySelectorAll('.quiz-card').forEach((card) => {
      const options = card.querySelectorAll('.quiz-option');
      const feedback = card.querySelector('.quiz-feedback');
      options.forEach((opt) => {
        opt.addEventListener('click', () => {
          const isCorrect = opt.dataset.correct === 'true';
          options.forEach((o) => {
            o.classList.remove('correct', 'wrong');
            if (o.dataset.correct === 'true') o.classList.add('correct');
          });
          if (!isCorrect) opt.classList.add('wrong');
          if (feedback) {
            feedback.className = 'quiz-feedback visible ' + (isCorrect ? 'correct' : 'wrong');
            feedback.innerHTML = isCorrect
              ? '<strong>✅ إجابة مظبوطة بالمللي!</strong> ' + (opt.dataset.explanation || card.dataset.explanation || '')
              : '<strong>💡 ركّز في الحتة دي:</strong> ' + (opt.dataset.explanation || card.dataset.explanation || '');
          }
        });
      });
    });
  }

  /* ------------------------------------------------------------------------
     6. Foreign Language Pronunciation (EN / DE / FR Web Speech API)
     ------------------------------------------------------------------------ */
  function initLanguageSpeech() {
    document.querySelectorAll('[data-speak-text]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!('speechSynthesis' in window)) return;
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(btn.dataset.speakText);
        utter.lang = btn.dataset.speakLang || 'en-US';
        utter.rate = parseFloat(btn.dataset.speakRate || '0.92');
        window.speechSynthesis.speak(utter);
      });
    });
  }

  /* ------------------------------------------------------------------------
     7. Mermaid.js Warm Zapier Theme Renderer
     ------------------------------------------------------------------------ */
  function initMermaidDiagrams() {
    if (!document.querySelector('.mermaid')) return;
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js';
    script.onload = () => {
      window.mermaid.initialize({
        startOnLoad: true,
        theme: 'base',
        themeVariables: {
          primaryColor: '#FFF1EB',
          primaryTextColor: '#1F1B18',
          primaryBorderColor: '#FF4F00',
          lineColor: '#4A443F',
          secondaryColor: '#EAF6F0',
          tertiaryColor: '#EDF3FF',
          fontFamily: 'Cairo, IBM Plex Sans Arabic, sans-serif',
        },
      });
    };
    document.head.appendChild(script);
  }

  /* ------------------------------------------------------------------------
     9. Image Lightbox — click any content image to see it enlarged in a popup.
        Small images are scaled up (up to 4x, capped to the viewport).
     ------------------------------------------------------------------------ */
  function initImageLightbox() {
    const overlay = document.createElement('div');
    overlay.className = 'img-lightbox';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'الصورة مكبّرة');
    overlay.hidden = true;
    overlay.innerHTML =
      '<button type="button" class="img-lightbox-close" aria-label="إغلاق">×</button>' +
      '<img alt="" /><div class="img-lightbox-caption"></div>';
    document.body.appendChild(overlay);

    const big = overlay.querySelector('img');
    const caption = overlay.querySelector('.img-lightbox-caption');

    function open(img) {
      big.src = img.currentSrc || img.src;
      big.alt = img.alt || '';
      big.style.width = '';
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      if (w && h) {
        const scale = Math.min((window.innerWidth * 0.9) / w, (window.innerHeight * 0.7) / h, 4);
        if (scale > 1) big.style.width = Math.round(w * scale) + 'px';
      }
      const card = img.closest('.figure-card');
      const cap = card && card.querySelector('.figure-caption');
      const text = cap ? cap.textContent.trim() : '';
      caption.textContent = text;
      caption.style.display = text ? '' : 'none';
      overlay.hidden = false;
      document.body.classList.add('lightbox-open');
    }

    function close() {
      overlay.hidden = true;
      big.removeAttribute('src');
      document.body.classList.remove('lightbox-open');
    }

    overlay.addEventListener('click', close);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !overlay.hidden) close();
    });
    document.addEventListener('click', (e) => {
      const img = e.target instanceof Element && e.target.closest('main img');
      if (img && overlay.hidden) open(img);
    });
  }


  /* ------------------------------------------------------------------------
     10. Language learning: audio/video tools, auto-checked exercises, guided conversations
     ------------------------------------------------------------------------ */
  function normAnswer(text) {
    return (text || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/[^a-z0-9'\s-]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function initMediaCards() {
    document.querySelectorAll('.media-card').forEach((card) => {
      const player = card.querySelector('audio, video');
      if (!player) return;
      card.querySelectorAll('[data-speed]').forEach((btn) => {
        btn.addEventListener('click', () => {
          player.playbackRate = parseFloat(btn.dataset.speed);
          card.querySelectorAll('[data-speed]').forEach((b) => b.classList.toggle('active', b === btn));
        });
      });
      const replay = card.querySelector('[data-replay]');
      if (replay) replay.addEventListener('click', () => { player.currentTime = 0; player.play(); });
      const alt = card.querySelector('[data-video-alt]');
      if (alt && player.dataset.altSrc) {
        const plain = player.getAttribute('src');
        alt.addEventListener('click', () => {
          const t = player.currentTime;
          const on = player.getAttribute('src') === plain;
          player.setAttribute('src', on ? player.dataset.altSrc : plain);
          player.currentTime = t;
          alt.classList.toggle('active', on);
          alt.textContent = on ? 'من غير ترجمة' : 'بالترجمة على الشاشة';
          player.play();
        });
      }
    });
    /* one sound at a time on the page */
    document.addEventListener('play', (e) => {
      document.querySelectorAll('audio, video').forEach((m) => { if (m !== e.target) m.pause(); });
    }, true);
  }

  function exStore(card) {
    const st = loadState();
    st.exercises = st.exercises && typeof st.exercises === 'object' ? st.exercises : {};
    const key = (location.pathname.split('/').pop() || '') + '|' + (card.dataset.src || '');
    return { st, key };
  }

  /* ---- Saved answers and progress tracker --------------------------------------------------------
     Every exercise keeps its answers in the item's state (localStorage + /api/state), so a reload or another
     browser shows them again. An exercise is "done" once it is checked (or every tap item is answered);
     a station, a lesson and the unit are done when all their exercises are. */
  const PAGE = location.pathname.split('/').pop() || 'index';
  let saveTimer = null;

  function answers() {
    const st = loadState();
    st.answers = st.answers && typeof st.answers === 'object' ? st.answers : {};
    return st;
  }

  function persistSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveState(loadState()), 400);
  }

  function taskCards(root) {
    return [].slice.call((root || document).querySelectorAll('.ex-card, .dialogue-card'));
  }

  function keyCards() {
    taskCards().forEach((c, i) => { c.dataset.key = PAGE + '|' + i + '|' + (c.dataset.src || ''); });
  }

  function isDone(card) {
    const a = answers().answers[card.dataset.key];
    return !!(a && a.done);
  }

  function progressOf(root) {
    const list = taskCards(root);
    return { done: list.filter(isDone).length, total: list.length };
  }

  const CHECK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';

  function paintCard(card) {
    const a = answers().answers[card.dataset.key];
    const head = card.querySelector('.ex-head-text');
    let tag = card.querySelector('.ex-status');
    card.classList.toggle('is-done', !!(a && a.done));
    if (!a || !a.done) { if (tag) tag.remove(); return; }
    if (!tag && head) { tag = document.createElement('span'); tag.className = 'ex-status'; head.appendChild(tag); }
    if (!tag) return;
    const sc = a.total ? ' · ' + a.right + ' من ' + a.total : '';
    tag.innerHTML = CHECK_SVG + '<span>' + (a.revealed ? 'اتحلّ بالإجابات' : 'اتحلّ') + sc + '</span>';
  }

  function refreshTracker() {
    taskCards().forEach(paintCard);
    document.dispatchEvent(new CustomEvent('ex-progress'));
  }

  function initExercises() {
    keyCards();
    document.querySelectorAll('.ex-card').forEach((card) => {
      const kind = card.dataset.exKind;
      const score = card.querySelector('.ex-score');
      const note = card.querySelector('.ex-note');
      const mark = (item, ok) => {
        item.classList.toggle('is-right', ok === true);
        item.classList.toggle('is-wrong', ok === false);
        const m = item.querySelector('.ex-mark');
        if (m) m.textContent = ok === true ? 'صح' : ok === false ? 'راجعها' : '';
      };
      const items = () => [].slice.call(card.querySelectorAll('.ex-items > .ex-item, .ex-match-left > .ex-item'));

      /* gap: inputs + optional word bank (tap a chip to fill the focused or first empty gap) */
      let lastGap = null;
      card.querySelectorAll('.ex-gap').forEach((g) => {
        g.addEventListener('focus', () => { lastGap = g; });
        g.addEventListener('keydown', (e) => { if (e.key === 'Enter') check(); });
        g.addEventListener('input', () => save(false));
      });
      card.querySelectorAll('.ex-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          const gaps = [].slice.call(card.querySelectorAll('.ex-gap'));
          const target = (lastGap && !lastGap.value) ? lastGap : gaps.find((g) => !g.value) || lastGap;
          if (!target) return;
          target.value = chip.textContent;
          chip.classList.add('used');
          const next = gaps.find((g) => !g.value);
          if (next) { next.focus(); lastGap = next; }
          save(false);
        });
      });

      /* choose / tf / sort / stress: instant feedback per item */
      card.querySelectorAll('.ex-item[data-a] .ex-opt').forEach((opt) => {
        opt.addEventListener('click', () => {
          const item = opt.closest('.ex-item');
          item.querySelectorAll('.ex-opt').forEach((o) => o.classList.remove('picked', 'right', 'wrong'));
          opt.classList.add('picked');
          const ok = opt.dataset.i === item.dataset.a;
          opt.classList.add(ok ? 'right' : 'wrong');
          mark(item, ok);
          updateScore(false);
          save(false);
        });
      });

      /* match: tap a left item, then its partner on the right */
      const setPair = (left, text) => {
        let chip = left.querySelector('.ex-pair');
        if (!text) { if (chip) chip.remove(); return; }
        if (!chip) { chip = document.createElement('span'); chip.className = 'ex-pair'; left.appendChild(chip); }
        chip.textContent = text;
        chip.setAttribute('dir', /[\u0600-\u06FF]/.test(text) ? 'rtl' : 'ltr');
      };
      const right = card.querySelector('.ex-match-right[data-shuffle]');
      if (right) shuffle([].slice.call(right.children)).forEach((b) => right.appendChild(b));
      let pickedLeft = null;
      card.querySelectorAll('.ex-left').forEach((l) => {
        l.addEventListener('click', () => {
          card.querySelectorAll('.ex-left').forEach((x) => x.classList.remove('picked'));
          pickedLeft = l;
          l.classList.add('picked');
        });
      });
      card.querySelectorAll('.ex-right').forEach((r) => {
        r.addEventListener('click', () => {
          if (!pickedLeft) return;
          card.querySelectorAll(`.ex-right[data-paired="${pickedLeft.dataset.k}"]`).forEach((x) => { delete x.dataset.paired; x.classList.remove('paired'); });
          const old = r.dataset.paired;
          if (old !== undefined) {
            const ol = card.querySelector(`.ex-left[data-k="${old}"]`);
            if (ol) { ol.classList.remove('paired'); ol.removeAttribute('data-with'); setPair(ol, ''); }
          }
          r.dataset.paired = pickedLeft.dataset.k;
          r.classList.add('paired');
          pickedLeft.dataset.with = r.dataset.k;
          pickedLeft.classList.add('paired');
          pickedLeft.classList.remove('picked');
          setPair(pickedLeft, r.textContent.trim());
          pickedLeft = null;
          save(false);
        });
      });

      /* order: tap words to build the sentence, tap a built word to send it back */
      items().forEach((it) => it.querySelectorAll('.ex-word').forEach((w, k) => { w.dataset.w = k; }));
      card.querySelectorAll('.ex-item[data-a] .ex-word').forEach((w) => {
        w.addEventListener('click', () => {
          const item = w.closest('.ex-item');
          const built = item.querySelector('.ex-built');
          const bank = item.querySelector('.ex-words');
          (w.parentElement === bank ? built : bank).appendChild(w);
          mark(item, null);
          save(false);
        });
      });

      function itemResult(item) {
        if (kind === 'gap') {
          const gaps = [].slice.call(item.querySelectorAll('.ex-gap'));
          let ok = true;
          gaps.forEach((g) => {
            const right = g.dataset.a.split('|').some((a) => normAnswer(a) === normAnswer(g.value));
            g.classList.toggle('right', right);
            g.classList.toggle('wrong', !right && !!g.value);
            ok = ok && right;
          });
          return ok;
        }
        if (kind === 'match') {
          const l = item.querySelector('.ex-left');
          return l.dataset.with === l.dataset.k;
        }
        if (kind === 'order') {
          const words = [].slice.call(item.querySelectorAll('.ex-built .ex-word')).map((w) => w.textContent).join(' ');
          return normAnswer(words) === normAnswer(item.dataset.a);
        }
        const picked = item.querySelector('.ex-opt.picked');
        return !!picked && picked.dataset.i === item.dataset.a;
      }

      function updateScore(final, quiet) {
        const list = items();
        const right = list.filter(itemResult).length;
        if (score) score.textContent = right + ' / ' + list.length + (right === list.length ? ' · برافو عليك' : '');
        if (final) {
          list.forEach((it) => mark(it, itemResult(it)));
          if (note) note.hidden = false;
          if (quiet) return;
          const { st, key } = exStore(card);
          st.exercises[key] = Math.max(st.exercises[key] || 0, Math.round(right / Math.max(1, list.length) * 100));
          persistSoon();
        }
      }

      function check() { updateScore(true); save(true); }

      function reveal() {
        if (kind === 'gap') card.querySelectorAll('.ex-gap').forEach((g) => { g.value = g.dataset.a.split('|')[0]; });
        if (kind === 'match') {
          card.querySelectorAll('.ex-left').forEach((l) => {
            l.dataset.with = l.dataset.k;
            const r = card.querySelector(`.ex-right[data-k="${l.dataset.k}"]`);
            if (r) setPair(l, r.textContent.trim());
          });
        }
        if (kind === 'order') {
          items().forEach((item) => {
            const built = item.querySelector('.ex-built');
            const bank = item.querySelector('.ex-words');
            const pool = [].slice.call(item.querySelectorAll('.ex-word'));
            pool.forEach((w) => bank.appendChild(w));
            item.dataset.a.split(/\s+/).forEach((word) => {
              const w = pool.find((x) => x.parentElement === bank && normAnswer(x.textContent) === normAnswer(word));
              if (w) built.appendChild(w);
            });
          });
        }
        if (['choose', 'tf', 'sort', 'stress'].includes(kind)) {
          items().forEach((item) => {
            item.querySelectorAll('.ex-opt').forEach((o) => {
              o.classList.toggle('picked', o.dataset.i === item.dataset.a);
              o.classList.toggle('right', o.dataset.i === item.dataset.a);
              o.classList.remove('wrong');
            });
          });
        }
        updateScore(true);
        save(true, true);
      }

      function reset() {
        card.querySelectorAll('.ex-gap').forEach((g) => { g.value = ''; g.classList.remove('right', 'wrong'); });
        card.querySelectorAll('.ex-chip').forEach((c) => c.classList.remove('used'));
        card.querySelectorAll('.ex-opt').forEach((o) => o.classList.remove('picked', 'right', 'wrong'));
        card.querySelectorAll('.ex-left, .ex-right').forEach((x) => { x.classList.remove('paired', 'picked'); x.removeAttribute('data-with'); x.removeAttribute('data-paired'); });
        card.querySelectorAll('.ex-pair').forEach((c) => c.remove());
        card.querySelectorAll('.ex-item').forEach((item) => {
          const bank = item.querySelector('.ex-words');
          if (bank) shuffle([].slice.call(item.querySelectorAll('.ex-word'))).forEach((w) => bank.appendChild(w));
          mark(item, null);
        });
        if (score) score.textContent = '';
        if (note) note.hidden = true;
        const st = answers();
        delete st.answers[card.dataset.key];
        persistSoon();
        refreshTracker();
      }

      /* what the learner did, as plain data */
      function snapshot() {
        if (kind === 'gap') return [].slice.call(card.querySelectorAll('.ex-gap')).map((g) => g.value);
        if (kind === 'match') return [].slice.call(card.querySelectorAll('.ex-left')).map((l) => (l.dataset.with === undefined ? null : l.dataset.with));
        if (kind === 'order') return items().map((it) => [].slice.call(it.querySelectorAll('.ex-built .ex-word')).map((w) => w.dataset.w));
        return items().map((it) => { const o = it.querySelector('.ex-opt.picked'); return o ? o.dataset.i : null; });
      }

      function restore(v) {
        if (!Array.isArray(v)) return;
        if (kind === 'gap') {
          card.querySelectorAll('.ex-gap').forEach((g, k) => { if (typeof v[k] === 'string') g.value = v[k]; });
          card.querySelectorAll('.ex-chip').forEach((ch) => { if (v.includes(ch.textContent)) ch.classList.add('used'); });
        } else if (kind === 'match') {
          card.querySelectorAll('.ex-left').forEach((l, k) => {
            if (v[k] === null || v[k] === undefined) return;
            const r = card.querySelector(`.ex-right[data-k="${v[k]}"]`);
            if (!r) return;
            l.dataset.with = v[k];
            l.classList.add('paired');
            r.dataset.paired = l.dataset.k;
            r.classList.add('paired');
            setPair(l, r.textContent.trim());
          });
        } else if (kind === 'order') {
          items().forEach((it, k) => {
            const built = it.querySelector('.ex-built');
            (v[k] || []).forEach((w) => { const el = it.querySelector(`.ex-word[data-w="${w}"]`); if (el) built.appendChild(el); });
          });
        } else {
          items().forEach((it, k) => {
            if (v[k] === null || v[k] === undefined) return;
            const o = it.querySelector(`.ex-opt[data-i="${v[k]}"]`);
            if (!o) return;
            o.classList.add('picked', o.dataset.i === it.dataset.a ? 'right' : 'wrong');
            mark(it, o.dataset.i === it.dataset.a);
          });
        }
      }

      function save(checked, revealed) {
        const st = answers();
        const prev = st.answers[card.dataset.key] || {};
        const list = items();
        const right = list.filter(itemResult).length;
        const instant = ['choose', 'tf', 'sort', 'stress'].includes(kind);
        const allTapped = instant && list.every((it) => it.querySelector('.ex-opt.picked'));
        st.answers[card.dataset.key] = {
          v: snapshot(), n: list.length, right, total: list.length,
          checked: !!(checked || prev.checked), revealed: !!(revealed || prev.revealed),
          done: !!(checked || prev.done || allTapped), t: Date.now(),
        };
        persistSoon();
        refreshTracker();
      }

      const c = card.querySelector('[data-ex-check]');
      const r = card.querySelector('[data-ex-reveal]');
      const z = card.querySelector('[data-ex-reset]');
      if (c) c.addEventListener('click', check);
      if (r) r.addEventListener('click', reveal);
      if (z) z.addEventListener('click', reset);
      const saved = answers().answers[card.dataset.key];
      if (saved && saved.n === items().length) {
        restore(saved.v);
        if (saved.checked) updateScore(true, true); else updateScore(false);
        if (score && !saved.checked && !saved.done) score.textContent = '';
      } else {
        const { st, key } = exStore(card);
        if (score && st.exercises[key] !== undefined) score.textContent = 'أحسن نتيجة قبل كده: ' + st.exercises[key] + '%';
      }
      paintCard(card);
    });
  }

  /* Audio player drawn in the page's own language: play/pause, scrub, time, back 5 seconds, slower. */
  const ICON = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>',
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z"/></svg>',
  };

  function clock(t) {
    if (!isFinite(t)) return '0:00';
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function initAudioPlayers() {
    document.querySelectorAll('.media-card audio, .ex-media audio').forEach((audio) => {
      audio.controls = false;
      audio.hidden = true;
      const ui = document.createElement('div');
      ui.className = 'player';
      ui.setAttribute('dir', 'ltr');
      ui.innerHTML =
        '<button type="button" class="player-play" aria-label="تشغيل">' + ICON.play + '</button>' +
        '<div class="player-track"><input type="range" class="player-seek" min="0" max="1000" value="0" aria-label="مكان التشغيل" />' +
        '<span class="player-time">0:00 / 0:00</span></div>' +
        '<button type="button" class="player-btn" data-back aria-label="ارجع 5 ثواني">' + ICON.back + '<span>5</span></button>' +
        '<button type="button" class="player-btn player-rate" aria-label="السرعة">1×</button>';
      audio.after(ui);
      const play = ui.querySelector('.player-play');
      const seek = ui.querySelector('.player-seek');
      const time = ui.querySelector('.player-time');
      const rate = ui.querySelector('.player-rate');
      const paint = () => {
        const d = audio.duration || 0;
        if (!seek.dataset.dragging) seek.value = d ? Math.round(audio.currentTime / d * 1000) : 0;
        seek.style.setProperty('--p', (seek.value / 10) + '%');
        time.textContent = clock(audio.currentTime) + ' / ' + clock(d);
      };
      play.addEventListener('click', () => { if (audio.paused) audio.play(); else audio.pause(); });
      audio.addEventListener('play', () => { play.innerHTML = ICON.pause; play.setAttribute('aria-label', 'إيقاف'); ui.classList.add('is-playing'); });
      audio.addEventListener('pause', () => { play.innerHTML = ICON.play; play.setAttribute('aria-label', 'تشغيل'); ui.classList.remove('is-playing'); });
      audio.addEventListener('timeupdate', paint);
      audio.addEventListener('loadedmetadata', paint);
      audio.addEventListener('ended', () => { audio.currentTime = 0; paint(); });
      seek.addEventListener('input', () => {
        seek.dataset.dragging = '1';
        if (audio.duration) audio.currentTime = seek.value / 1000 * audio.duration;
        paint();
      });
      seek.addEventListener('change', () => { delete seek.dataset.dragging; });
      ui.querySelector('[data-back]').addEventListener('click', () => { audio.currentTime = Math.max(0, audio.currentTime - 5); });
      rate.addEventListener('click', () => {
        audio.playbackRate = audio.playbackRate === 1 ? 0.75 : 1;
        rate.textContent = audio.playbackRate === 1 ? '1×' : '0.75×';
        rate.classList.toggle('active', audio.playbackRate !== 1);
      });
    });
  }

  /* Lesson player for language courses: one lesson (section) and one station on screen at a time. */
  function initLessonPlayer() {
    if (!document.body.classList.contains('lang-course') || document.body.classList.contains('lang-index')) return;
    const lessons = [].slice.call(document.querySelectorAll('section.book-section'));
    if (!lessons.length) return;
    const pageKey = 'lesson_pos_' + location.pathname;
    const bar = document.createElement('nav');
    bar.className = 'lesson-bar';
    bar.setAttribute('aria-label', 'الدروس');
    const steps = document.createElement('div');
    steps.className = 'lesson-steps';
    const tabs = document.createElement('div');
    tabs.className = 'station-tabs';
    tabs.setAttribute('role', 'tablist');
    bar.appendChild(steps);
    bar.appendChild(tabs);
    lessons[0].before(bar);
    let current = 0;
    let station = 0;

    lessons.forEach((sec, i) => {
      const num = sec.querySelector('.sec-num');
      const title = sec.querySelector('.section-title');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lesson-step';
      const name = title ? [].slice.call(title.childNodes).filter((n) => !(n.classList && (n.classList.contains('sec-num') || n.classList.contains('sec-en')))).map((n) => n.textContent).join('').trim() : '';
      b.innerHTML = '<span class="lesson-step-num">' + (num ? num.textContent : i + 1) + '</span><span class="lesson-step-name"></span>';
      b.querySelector('.lesson-step-name').textContent = name;
      b.addEventListener('click', () => show(i, 0, true));
      steps.appendChild(b);
      const nav = document.createElement('div');
      nav.className = 'station-nav';
      nav.innerHTML = '<button type="button" class="btn" data-prev>السابق</button><span class="station-count"></span><button type="button" class="btn primary" data-next>التالي</button>';
      sec.appendChild(nav);
      nav.querySelector('[data-prev]').addEventListener('click', () => move(-1));
      nav.querySelector('[data-next]').addEventListener('click', () => move(1));
      sec._stations = [].slice.call(sec.querySelectorAll('.station'));
      sec._nav = nav;
    });

    function box(sec) {
      return document.querySelector('input[data-complete-id$="-' + sec.dataset.srcSection + '"]');
    }

    /* tracker: counts on lesson steps and station tabs; a lesson whose exercises are all done is ticked,
       and the unit is ticked when every lesson is */
    function paintProgress() {
      lessons.forEach((sec, k) => {
        const pr = progressOf(sec);
        const b = box(sec);
        if (pr.total && pr.done === pr.total && b && !b.checked) b.click();
        const step = steps.children[k];
        if (!step) return;
        let cnt = step.querySelector('.lesson-step-count');
        if (!cnt) { cnt = document.createElement('span'); cnt.className = 'lesson-step-count'; step.appendChild(cnt); }
        cnt.textContent = pr.total ? pr.done + '/' + pr.total : '';
        step.classList.toggle('done', !!(b && b.checked));
        step.style.setProperty('--done', pr.total ? Math.round(pr.done / pr.total * 100) + '%' : '0%');
      });
      const sec = lessons[current];
      [].slice.call(tabs.children).forEach((t, k) => {
        const st = sec._stations[k];
        if (!st) return;
        const pr = progressOf(st);
        let cnt = t.querySelector('.tab-count');
        if (!cnt) { cnt = document.createElement('span'); cnt.className = 'tab-count'; t.appendChild(cnt); }
        cnt.textContent = pr.total ? pr.done + '/' + pr.total : '';
        t.classList.toggle('done', pr.total > 0 && pr.done === pr.total);
      });
      const unit = document.querySelector('.chapter-footer input[data-complete-id]');
      if (unit && !unit.checked && lessons.every((l) => { const b = box(l); return b && b.checked; })) unit.click();
    }
    document.addEventListener('ex-progress', paintProgress);

    function move(delta) {
      const sec = lessons[current];
      const n = sec._stations.length || 1;
      if (station + delta >= 0 && station + delta < n) return show(current, station + delta, true);
      if (delta > 0) {
        const b = box(sec);
        if (b && !b.checked) b.click();
        if (current + 1 < lessons.length) return show(current + 1, 0, true);
        const recap = document.querySelector('[data-recap]');
        if (recap) recap.hidden = false;
        const footer = document.querySelector('.chapter-footer');
        if (footer) { footer.hidden = false; (recap || footer).scrollIntoView({ behavior: 'smooth' }); }
        return;
      }
      if (current > 0) show(current - 1, Math.max(0, (lessons[current - 1]._stations.length || 1) - 1), true);
    }

    function show(i, s, scroll) {
      current = Math.max(0, Math.min(lessons.length - 1, i));
      const sec = lessons[current];
      const n = sec._stations.length;
      station = Math.max(0, Math.min((n || 1) - 1, s));
      lessons.forEach((l, k) => { l.hidden = k !== current; });
      [].slice.call(steps.children).forEach((b, k) => {
        b.classList.toggle('active', k === current);
        if (k === current) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
        const done = box(lessons[k]);
        b.classList.toggle('done', !!(done && done.checked));
      });
      tabs.innerHTML = '';
      sec._stations.forEach((st, k) => {
        st.hidden = k !== station;
        const t = document.createElement('button');
        t.type = 'button';
        t.className = 'station-tab' + (k === station ? ' active' : '');
        t.setAttribute('role', 'tab');
        t.setAttribute('aria-selected', k === station ? 'true' : 'false');
        const ar = st.querySelector('.station-ar');
        const label = document.createElement('span');
        label.textContent = ar ? ar.textContent : String(k + 1);
        t.appendChild(label);
        t.addEventListener('click', () => show(current, k, true));
        tabs.appendChild(t);
      });
      tabs.hidden = n < 2;
      const last = current === lessons.length - 1 && station >= n - 1;
      sec._nav.querySelector('[data-prev]').disabled = current === 0 && station === 0;
      sec._nav.querySelector('[data-next]').textContent = station < n - 1 ? 'التالي' : last ? 'خلصت الوحدة' : 'الدرس اللي بعده';
      sec._nav.querySelector('.station-count').textContent = n > 1 ? (station + 1) + ' من ' + n : '';
      const footer = document.querySelector('.chapter-footer');
      if (footer) footer.hidden = !last;
      const recap = document.querySelector('[data-recap]');
      if (recap) recap.hidden = !last;
      document.querySelectorAll('audio, video').forEach((m) => m.pause());
      try { localStorage.setItem(pageKey, current + ':' + station); } catch (_) {}
      try { history.replaceState(null, '', '#' + sec.id + (station ? '/' + (station + 1) : '')); } catch (_) {}
      const active = steps.children[current];
      if (active) steps.scrollLeft = active.offsetLeft - steps.clientWidth / 2 + active.clientWidth / 2;
      if (scroll) window.scrollTo({ top: Math.max(0, bar.getBoundingClientRect().top + window.scrollY - 8), behavior: 'smooth' });
      paintProgress();
    }

    let start = [0, 0];
    const m = /^#(s-[\w-]+)(?:\/(\d+))?/.exec(location.hash);
    if (m) {
      const k = lessons.findIndex((l) => l.id === m[1]);
      if (k >= 0) start = [k, m[2] ? parseInt(m[2], 10) - 1 : 0];
    } else {
      try {
        const saved = (localStorage.getItem(pageKey) || '').split(':');
        if (saved.length === 2) start = [parseInt(saved[0], 10) || 0, parseInt(saved[1], 10) || 0];
      } catch (_) {}
    }
    show(start[0], start[1], false);
    window.addEventListener('hashchange', () => {
      const h = /^#(s-[\w-]+)(?:\/(\d+))?/.exec(location.hash);
      const k = h ? lessons.findIndex((l) => l.id === h[1]) : -1;
      if (k >= 0) show(k, h[2] ? parseInt(h[2], 10) - 1 : 0, true);
    });
  }

  /* Section & sub-topic player for regular books/docs/videos: one section and one sub-topic (h3) at a time,
     matching the coursebook step-by-step navigation. */
  function initBookSectionPlayer() {
    if (document.body.classList.contains('lang-course')) return;
    const sections = [].slice.call(document.querySelectorAll('main.main-stage > section.book-section'));
    if (!sections.length) return;
    document.body.classList.add('book-paged');
    const pageKey = 'lesson_pos_' + location.pathname;
    const bar = document.createElement('nav');
    bar.className = 'lesson-bar';
    bar.setAttribute('aria-label', 'أقسام فرعية');
    const tabs = document.createElement('div');
    tabs.className = 'station-tabs';
    tabs.setAttribute('role', 'tablist');
    bar.appendChild(tabs);
    sections[0].before(bar);

    let current = 0;
    let station = 0;

    function groupStations(sec) {
      const children = [].slice.call(sec.children);
      const head = children.find((el) => el.classList && el.classList.contains('section-header'));
      const rest = children.filter((el) => el !== head);
      const groups = [];
      let cur = { title: 'مقدمة', nodes: [] };
      rest.forEach((node) => {
        if (node.tagName === 'H3' && node.classList.contains('section-subtitle')) {
          if (cur.nodes.length) groups.push(cur);
          cur = { title: node.textContent.trim(), nodes: [node] };
        } else {
          cur.nodes.push(node);
        }
      });
      if (cur.nodes.length) groups.push(cur);
      if (!groups.length) groups.push({ title: 'المحتوى', nodes: [] });
      sec._stations = groups.map((g) => {
        const div = document.createElement('div');
        div.className = 'station';
        div.dataset.stationTitle = g.title;
        g.nodes.forEach((n) => div.appendChild(n));
        sec.appendChild(div);
        return div;
      });
    }

    function box(sec) {
      return document.querySelector('.sidebar input[data-complete-id$="-' + sec.dataset.srcSection + '"]');
    }

    sections.forEach((sec) => {
      groupStations(sec);
      const nav = document.createElement('div');
      nav.className = 'station-nav';
      nav.innerHTML = '<button type="button" class="btn" data-prev>السابق</button><span class="station-count"></span><button type="button" class="btn primary" data-next>التالي</button>';
      sec.appendChild(nav);
      nav.querySelector('[data-prev]').addEventListener('click', () => move(-1));
      nav.querySelector('[data-next]').addEventListener('click', () => move(1));
      sec._nav = nav;
    });

    function syncSidebar(sec) {
      const links = [].slice.call(document.querySelectorAll('.sidebar .nav-item[href^="#"]'));
      links.forEach((a) => {
        a.classList.toggle('active', a.getAttribute('href') === '#' + sec.id);
      });
    }

    [].slice.call(document.querySelectorAll('.sidebar .nav-item[href^="#"]')).forEach((a) => {
      a.addEventListener('click', (e) => {
        const targetId = a.getAttribute('href').slice(1);
        const idx = sections.findIndex((s) => s.id === targetId);
        if (idx >= 0) {
          e.preventDefault();
          show(idx, 0, true);
        }
      });
    });

    function move(delta) {
      const sec = sections[current];
      const n = sec._stations.length || 1;
      if (station + delta >= 0 && station + delta < n) return show(current, station + delta, true);
      if (delta > 0) {
        const b = box(sec);
        if (b && !b.checked) b.click();
        if (current + 1 < sections.length) return show(current + 1, 0, true);
        const recap = document.querySelector('[data-recap], .recap-card');
        if (recap) recap.hidden = false;
        const footer = document.querySelector('.chapter-footer');
        if (footer) { footer.hidden = false; (recap || footer).scrollIntoView({ behavior: 'smooth' }); }
        return;
      }
      if (current > 0) show(current - 1, Math.max(0, (sections[current - 1]._stations.length || 1) - 1), true);
    }

    function show(i, s, scroll) {
      current = Math.max(0, Math.min(sections.length - 1, i));
      const sec = sections[current];
      const n = sec._stations.length;
      station = Math.max(0, Math.min((n || 1) - 1, s));
      sections.forEach((l, k) => { l.hidden = k !== current; });
      tabs.innerHTML = '';
      sec._stations.forEach((st, k) => {
        st.hidden = k !== station;
        const t = document.createElement('button');
        t.type = 'button';
        t.className = 'station-tab' + (k === station ? ' active' : '');
        t.setAttribute('role', 'tab');
        t.setAttribute('aria-selected', k === station ? 'true' : 'false');
        t.textContent = st.dataset.stationTitle || String(k + 1);
        t.addEventListener('click', () => show(current, k, true));
        tabs.appendChild(t);
      });
      bar.hidden = n < 2;
      const last = current === sections.length - 1 && station >= n - 1;
      sec._nav.querySelector('[data-prev]').disabled = current === 0 && station === 0;
      sec._nav.querySelector('[data-next]').textContent = station < n - 1 ? 'التالي' : last ? 'خلصت الفصل' : 'القسم اللي بعده';
      sec._nav.querySelector('.station-count').textContent = n > 1 ? (station + 1) + ' من ' + n : 'قسم ' + (current + 1) + ' من ' + sections.length;
      const footer = document.querySelector('.chapter-footer');
      if (footer) footer.hidden = !last;
      const recap = document.querySelector('[data-recap], .recap-card');
      if (recap) recap.hidden = !last;
      document.querySelectorAll('audio, video').forEach((m) => m.pause());
      try { localStorage.setItem(pageKey, current + ':' + station); } catch (_) {}
      try { history.replaceState(null, '', '#' + sec.id + (station ? '/' + (station + 1) : '')); } catch (_) {}
      syncSidebar(sec);
      if (scroll) {
        const anchor = bar.hidden ? sec : bar;
        window.scrollTo({ top: Math.max(0, anchor.getBoundingClientRect().top + window.scrollY - 64), behavior: 'smooth' });
      }
    }

    let start = [0, 0];
    const m = /^#(s-[\w-]+)(?:\/(\d+))?/.exec(location.hash);
    if (m) {
      const k = sections.findIndex((l) => l.id === m[1]);
      if (k >= 0) start = [k, m[2] ? parseInt(m[2], 10) - 1 : 0];
    } else {
      try {
        const saved = (localStorage.getItem(pageKey) || '').split(':');
        if (saved.length === 2) start = [parseInt(saved[0], 10) || 0, parseInt(saved[1], 10) || 0];
      } catch (_) {}
    }
    show(start[0], start[1], false);
    window.addEventListener('hashchange', () => {
      const h = /^#(s-[\w-]+)(?:\/(\d+))?/.exec(location.hash);
      const k = h ? sections.findIndex((l) => l.id === h[1]) : -1;
      if (k >= 0) show(k, h[2] ? parseInt(h[2], 10) - 1 : 0, true);
    });
  }


  /* Direction by content (language courses): a line with any Arabic reads right-to-left and sits on the right,
     even with English inside; a line that is only English reads left-to-right and sits on the left. */
  const AUTO_DIR = 'p, li, h1, h2, h3, h4, td, th, figcaption, summary, label, .ex-q, .ex-title, .ex-src, .ex-x, .ex-note, ' +
    '.ex-left, .ex-right, .dlg-en, .dlg-ar, .dlg-hint, .station-en, .sec-en, .title-en, .media-label, .callout-title, ' +
    '.table-note, .grammar-ar, .phrase-ar, .grammar-watch, .teacher-tip, .ltr-block, .lesson-step-name';
  const HAS_AR = /[؀-ۿ]/;
  const HAS_LATIN = /[A-Za-z]/;

  function applyAutoDir(root) {
    if (!document.body.classList.contains('lang-course')) return;
    (root || document).querySelectorAll(AUTO_DIR).forEach((el) => {
      if (el.closest('.vocab-card, .player, .top-navbar')) return;
      const text = el.textContent || '';
      const dir = HAS_AR.test(text) ? 'rtl' : HAS_LATIN.test(text) ? 'ltr' : '';
      if (!dir) return;
      el.setAttribute('dir', dir);
      el.classList.add('auto-dir');
    });
  }

  /* Guided conversation: pick a role; the other side speaks, you answer by tapping, typing or talking. */
  function initDialogues() {
    document.querySelectorAll('.dialogue-card').forEach((card) => {
      const lines = [].slice.call(card.querySelectorAll('.dlg-line'));
      const list = card.querySelector('.dlg-lines');
      const stage = card.querySelector('.dlg-stage');
      let me = null;
      let step = 0;

      function bubble(line, mine) {
        const b = document.createElement('div');
        b.className = 'dlg-bubble' + (mine ? ' mine' : '');
        b.innerHTML = line.innerHTML;
        stage.appendChild(b);
        applyAutoDir(b);
        b.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }

      function accepted(line, answer) {
        const got = normAnswer(answer);
        if (!got) return false;
        const target = normAnswer(line.dataset.en);
        if (got === target) return true;
        let keys = [];
        try { keys = JSON.parse(line.dataset.accept || '[]'); } catch (_) {}
        if (keys.length) return keys.every((k) => got.includes(normAnswer(k)));
        const want = target.split(' ').filter((w) => w.length > 2);
        const have = new Set(got.split(' '));
        return want.length > 0 && want.filter((w) => have.has(w)).length / want.length >= 0.6;
      }

      function finish() {
        const done = document.createElement('div');
        done.className = 'dlg-done';
        done.innerHTML = '<b>خلصت المحادثة.</b> جرّب الدور التاني.';
        stage.appendChild(done);
        const st = answers();
        st.answers[card.dataset.key] = { done: true, t: Date.now() };
        persistSoon();
        refreshTracker();
      }

      function next() {
        if (step >= lines.length) return finish();
        const line = lines[step];
        if (line.dataset.who !== me) {
          bubble(line, false);
          step += 1;
          return setTimeout(next, Math.min(2200, 600 + line.dataset.en.length * 25));
        }
        const turn = document.createElement('div');
        turn.className = 'dlg-turn';
        const hint = document.createElement('div');
        hint.className = 'dlg-hint';
        hint.textContent = 'دورك: رد بالإنجليزي';
        turn.appendChild(hint);
        let opts = [];
        try { opts = JSON.parse(line.dataset.opts || '[]'); } catch (_) {}
        if (opts.length) {
          const box = document.createElement('div');
          box.className = 'dlg-opts ltr-block';
          shuffle([line.dataset.en].concat(opts)).forEach((o) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'ex-opt en';
            b.textContent = o;
            b.addEventListener('click', () => {
              if (o === line.dataset.en) return good();
              b.classList.add('wrong');
              hint.textContent = 'قرّب: الرد ده مش مناسب هنا، جرّب تاني';
            });
            box.appendChild(b);
          });
          turn.appendChild(box);
        }
        const row = document.createElement('div');
        row.className = 'dlg-answer';
        const input = document.createElement('input');
        input.type = 'text';
        input.dir = 'ltr';
        input.placeholder = 'اكتب ردّك هنا';
        const send = document.createElement('button');
        send.type = 'button';
        send.className = 'btn primary';
        send.textContent = 'رد';
        const tryIt = () => {
          if (accepted(line, input.value)) return good();
          hint.textContent = 'قرّب، بس مش هي بالظبط. جرّب تاني أو دوس «مش عارف».';
          input.classList.add('wrong');
        };
        send.addEventListener('click', tryIt);
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') tryIt(); });
        row.appendChild(input);
        row.appendChild(send);
        const skip = document.createElement('button');
        skip.type = 'button';
        skip.className = 'btn';
        skip.textContent = 'مش عارف';
        skip.addEventListener('click', () => good(true));
        row.appendChild(skip);
        turn.appendChild(row);
        stage.appendChild(turn);
        input.focus({ preventScroll: true });

        function good(shown) {
          turn.remove();
          bubble(line, true);
          if (shown) stage.lastChild.classList.add('shown');
          step += 1;
          setTimeout(next, 500);
        }
      }

      card.querySelectorAll('[data-role]').forEach((btn) => {
        btn.addEventListener('click', () => {
          me = btn.dataset.role;
          step = 0;
          stage.innerHTML = '';
          stage.hidden = false;
          list.hidden = true;
          card.querySelectorAll('[data-role]').forEach((b) => b.classList.toggle('active', b === btn));
          next();
        });
      });
      paintCard(card);
      const all = card.querySelector('[data-dlg-all]');
      if (all) all.addEventListener('click', () => { stage.hidden = true; list.hidden = false; me = null; card.querySelectorAll('[data-role]').forEach((b) => b.classList.remove('active')); });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    hydrateState().then(initAll, initAll);
  });

  function initAll() {
    initNavigationAndProgress();
    initCodeBuilders();
    initLiveRunners();
    initConceptSimulators();
    initQuizzes();
    initLanguageSpeech();
    initTextHighlights();
    initMermaidDiagrams();
    initImageLightbox();
    initMediaCards();
    initAudioPlayers();
    initExercises();
    initDialogues();
    initLessonPlayer();
    initBookSectionPlayer();
    applyAutoDir();
  }
})();
