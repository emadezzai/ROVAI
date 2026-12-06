/* ==========================================================================
   Emad Web Explainer — Two-Way Interactive Learning Engine
   Powers:
   1. SPA / Multi-Page Navigation, Search & Progress Tracker (localStorage)
   2. Progressive Block-by-Block Code Builder ("بناء المشروع طوبة طوبة")
   3. Live Browser Code Sandbox (Python via Pyodide + HTML/CSS/JS/Vue Preview)
   4. Two-Way Concept Simulators & State Switchers ("حول الفكرة لتفاعل")
   5. Interactive Self-Check Quizzes & Flashcards
   6. Foreign Language Pronunciation (Web Speech API: EN / DE / FR)
   7. Mermaid.js Warm Theme Diagram Renderer
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEY = 'emad_web_explainer_' + (document.body.dataset.projectId || window.location.pathname);

  function loadState() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{"completed":{}}');
    } catch (_) {
      return { completed: {} };
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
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

  document.addEventListener('DOMContentLoaded', () => {
    initNavigationAndProgress();
    initCodeBuilders();
    initLiveRunners();
    initConceptSimulators();
    initQuizzes();
    initLanguageSpeech();
    initMermaidDiagrams();
  });
})();
