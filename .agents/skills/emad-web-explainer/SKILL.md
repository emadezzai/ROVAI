---
name: emad-web-explainer
description: "Standalone skill to transform any resource (3-hour video, official documentation, book/PDF, article, X/Twitter thread, language course in English/German/French, Odoo/Python/programming codebase, or scientific/sports topic) into a self-contained, two-way interactive website inside ~/Desktop/websites/NNN-<idea-name>/ in Egyptian Colloquial Arabic (العامية المصرية) with a calm Zapier-inspired theme, live browser code execution (Python/Vue/JS/CSS), progressive block-by-block builders for large 1,000+ line codebases, ordered asset extraction, diagrams, and interactive Q&A."
---

# 🌐 Emad Web Explainer (`emad-web-explainer`) — محرك تحويل المصادر لمواقع تعليمية تفاعلية شاملة

هذه المهارة (**Standalone Skill**) مستقلة تماماً عن مراحل الـ Workflow التلقائية (`emad-01-design` / `emad-02-plan` / `emad-03-action`)، وتُستدعى مباشرة عندما يعطيك المستخدم **فيديو (حتى لو 3 ساعات+)، أو توثيق موقع كبير (Documentation)، أو كتاب، أو رابط مقال / بوست X (Twitter)، أو كورس لغات (إنجليزي / ألماني / فرنسي)، أو كود برمجي (Python / Odoo / Vue / إلخ)، أو محتوى علمي / بطولات** ويطلب شرحه أو تحويله إلى موقع ويب تفاعلي.

---

## 🎯 الهدف الجوهري (The Core Mission)

تحويل أي مصدر خام إلى **تطبيق ويب أو موقع تفاعلي متكامل (`Interactive Web Application / HTML Website`)** داخل مجلد `~/Desktop/websites/NNN-<idea-name>/` بحيث يكون **المصدر الوحيد الكافي بنسبة 100%** الذي يغني المستخدم تماماً عن مشاهدة الفيديو الطويل أو قراءة التوثيق الممل أو الكتاب الجاف.

---

## 🧭 القواعد العشر الصارمة (10 Non-Negotiable Rules)

### 1. مسار الحفظ والترقيم التسلسلي التلقائي (`~/Desktop/websites/NNN-<slug>/`)
- يتم دائماً فحص مجلد الـ Home للمستخدم ثم `Desktop/websites` (`~/Desktop/websites/`).
- كل فكرة أو مصدر جديد يأخذ مجلداً مرقماً بـ **3 خانات بالترتيب التسلسلي التلقائي**:
  - الفكرة الأولى: `~/Desktop/websites/001-<idea-name>/`
  - الفكرة الثانية: `~/Desktop/websites/002-<idea-name>/`
  - الفكرة الثالثة: `~/Desktop/websites/003-<idea-name>/`
- استخدم دائماً السكريبت المدمج لإنشاء وتجهيز المجلد والـ Theme والمحرك التفاعلي أوتوماتيكياً:
  ```bash
  python3 "${SKILL_DIR}/scripts/init_website.py" "<idea-name>" --mode <spa|multipage> --source-type <video|documentation|book|article|language|code> --source-ref "<url-or-path>"
  ```
- جميع الأصول (الصور المسحوبة، لقطات الفيديو، الرسومات، ملفات الـ CSS والـ JS، والصفحات) تعيش بالكامل داخل نفس مجلد الفكرة (`001-.../`) حتى يشتغل الموقع فوراً بمجرد فتح `index.html`.

### 2. اختيار المعمارية حسب حجم المحتوى (SPA vs. Multi-Page Website)
- **الوضع الأول (`--mode spa` — تطبيق صفحة واحدة تفاعلي `Single-Page App`):**
  - يُستخدم مع: الفيديوهات (حتى لو فيديو 3 ساعات يُقسم لتبويبات ومحطات تفاعلية داخل نفس الصفحة)، المقالات، الروابط، بوستات X/Twitter، والدروس المركزة.
  - يتكون من `index.html` + `assets/` + `css/zapier-theme.css` + `js/interactive-engine.js` مع شريط جانبي للتنقل الفوري، فلتر بحث حي، ومؤشر تقدم يحفظ إنجاز المستخدم في `localStorage`.
- **الوضع الثاني (`--mode multipage` — موقع متعدد الصفحات مترابط `Multi-Page Website`):**
  - يُستخدم مع: الكتب الكاملة متعددة الفصول، مواقع الـ Documentation الضخمة، والكورسات الكبيرة متعددة الوحدات.
  - يكون `index.html` هو لوحة التحكم وخريطة الطريق الشاملة، وداخل `pages/` صفحة HTML تفاعلية مستقلة لكل فصل أو قسم (`pages/001-chapter-1.html`, `pages/002-chapter-2.html`...) مرتبطة بنفس الـ `assets/` ونفس حالة التقدم.

### 3. الشمولية الكاملة 100% ومنع الاختصار (Zero Skipping — Complete Source Replacement)
- **لو المصدر فيديو 3 ساعات:** استخرج الـ Transcript الكامل ولقطات الشاشة (Keyframes) عبر `yt-dlp` / `ffmpeg` (أو `.agents/skills/emad-watch/scripts/watch.py`). اشرح **نفس محتوى الـ 3 ساعات بالكامل وبنفس الأمثلة وبنفس الترتيب**، لأن المستخدم **لن يشاهد الفيديو** ويعتمد كلياً على الموقع.
- **لو المصدر Documentation لموقع كبير:** اسحب جميع الصور والمخططات بنفس الترتيب عبر:
  ```bash
  python3 "${SKILL_DIR}/scripts/extract_assets.py" "<doc-url-or-html>" --project-dir "~/Desktop/websites/NNN-<slug>"
  ```
  ثم أعد بناء الشرح (**Rebuild & Restructure — Not a Blind Clone**): إذا كان الـ Documentation يضع فيديو وتحته كلام يكرر نفس الفيديو أو حشو تسويقي، احذف التكرار والرغي ولكن **وصّل 100% من المعلومات والأمثلة والإعدادات والصور بنفس الترتيب**.
- **لو المصدر كتاب أو مقال أو رابط X/Twitter:** فكك كل فصل وكل فكرة وكل صورة بالترتيب الكامل دون إسقاط أي معلومة.

### 4. أسلوب الشرح: العامية المصرية الذكية، المباشرة، وبالتشبيهات (Straight to the Center)
- **ممنوع الكلام العلمي الجامد:** إياك أن تكتب عبارات مثل *«HTML هي لغة الترميز التشعبي...»*.
- **المطلوب دائماً:** ادخل في قلب المعنى فوراً (**Straight to the center / Straight to the meaning**) بدون رغي كثير:
  - **بتعمل إيه بالظبط في الحقيقة؟**
  - **تشبيه عملي من أرض الواقع (`.callout.analogy`)** يعرّي الفكرة ويخليها بديهية من أول نظرة.
  - **أمثلة حقيقية ملموسة.**
- راجع جدول التحويل التفصيلي في [`references/pedagogy-and-bidi-rules.md`](./references/pedagogy-and-bidi-rules.md).

### 5. تقطيع القطع الكبيرة والهايلايت (Chunking, Lists & Highlights)
- **ممنوع الفقرات الطويلة المتكتلة:** لو فيه قطعة شرح كبيرة:
  1. **تتقطع حتة حتة** داخل بطاقات منظمة.
  2. **تتعمل بشكل قوائم مرقمة (`<ul class="chunk-list">`)**.
  3. **يتعمل فيها Highlight (`<mark class="hl">...</mark>`)** على الكلمات والجمل الجوهرية عشان العين تلقط الزتونة في ثانية.

### 6. شرح كل مصطلح تقني + ضبط اتجاه العربي والإنجليزي (Strict RTL / LTR Bidi)
- **الاتجاه العام للموقع والشرح العربي:** من اليمين للشمال (`dir="rtl"`).
- **لو فيه كلام عربي وإنجليزي في نفس السطر:** يفضل السطر باتجاه العربي (`dir="rtl"`)، وتوضع الكلمة الإنجليزية داخل `<span class="en">...</span>` (`direction: ltr; unicode-bidi: isolate; display: inline-block;`) حتى لا يدخل الكلام أو الأقواس في بعضه أبداً.
- **لو فيه جملة إنجليزية كاملة أو كود أو فقرة بلغة أجنبية:** توضع في بلوك مستقل من الشمال لليمين (`dir="ltr" class="ltr-block"` و`text-align: left`).
- **كل مصطلح تقني يُكتب بالإنجليزي يُشرح معناه ووظيفته فوراً:** لا تكتب مصطلحاً تقنياً دون توضيح هو بيعمل إيه بالظبط بلغة بسيطة.

### 7. تحويل الفكرة لتفاعل ثنائي الاتجاه («حول الفكرة لتفاعل — Two-Way Interaction»)
- كل مفهوم رئيسي يجب أن يتحول إلى عنصر تفاعلي يجربه المستخدم بيده:
  - **محاكي المفاهيم التفاعلي (`[data-simulator]`):** أزرار تبديل حالات (مثلاً: «جرب تشغل الكود بـ Cache vs من غير Cache»، «شوف شكل الداتابيز قبل وبعد الـ Index») تغير الرسمة والنتيجة أمام عينه بحركة ناعمة.
  - **رسومات تفاعلية (`Mermaid flowchart TD` أو `SVG`):** خرائط تدفق واضحة ومنظمة.
  - **أسئلة وإجابات فورية (`.quiz-card`):** أسئلة فحص فهم تحت كل جزء؛ يضغط المستخدم على الاختيار فيظهر له فوراً ليه الإجابة دي صح وليه الباقي غلط.

### 8. التعامل الذكي مع الكود البرمجي (Live Browser Execution vs. 1,000-Line Block Builder)

#### أ. لو الكود ينفع يترن جوة المتصفح (`Python`, `Vue`, `JS`, `HTML/CSS`, ألوان، معادلات):
- استخدم مكون **المشغل الحي (`.live-runner`)** المدمج في `interactive-engine.js`:
  - **Python:** يعمل مباشرة داخل المتصفح عبر **Pyodide WebAssembly** (`data-lang="python"`)، يقدر المستخدم يعدل الكود ويضغط **«▶ شغّل الكود (Run)»** ويشوف الناتج فوراً!
  - **Vue.js / HTML / CSS / ألوان / DOM:** يعمل مباشرة داخل معاينة حية (`iframe.live-preview-iframe`) مع أدوات تحكم (Color pickers, sliders, live code editor).

#### ب. لو الكود كبير جداً أو ما ينفعش يترن في المتصفح (مثلاً 1,000 سطر كود، موديول `Odoo`، مشروع كامل):
- **ممنوع منعاً باتاً:** إياك أن تضع الـ 1,000 سطر كود (أو صفحتين ثلاثة كود) مرة واحدة وتكتب تحتها جملتين شرح!
- **المطلوب إجبارياً — بانِي المشروع طوبة طوبة (`.code-builder`):**
  - قسّم الكود الكبير إلى **طوبات منطقية متتالية (`Block 1` -> `Block 2` -> ... -> `Block N`)**.
  - في كل طوبة، يعرض المكون التفاعلي 3 زوايا بالعامية المصرية:
    1. **💡 ليه وإزاي بتشتغل؟ (`why-how`):** ليه الطوبة دي موجودة أصلاً؟ وإزاي بتشتغل سطر بسطر؟
    2. **🔄 لو فيه بديل كنا عملنا إيه؟ (`alternative`):** إيه البديل التاني اللي كان ممكن يتكتب؟ وليه طريقتنا دي أحسن؟
    3. **🧱 تجميع المشروع لحد هنا (`assembled`):** يعرض الكود متجمعاً فوق بعضه خطوة بخطوة (مع تظليل الطوبة الجديدة بالبرتقالي) لغاية ما المستخدم يوصل في آخر طوبة إنه فاهم المشروع الـ 1,000 سطر بالكامل من جوه لبره!
- راجع القوالب الجاهزة للكود الحي وبانِي المشاريع في [`references/code-and-domain-patterns.md`](./references/code-and-domain-patterns.md).

### 9. دعم شامل لكل المجالات (البرمجة، Odoo، العلوم، اللغات الإنجليزية/الألمانية/الفرنسية، البطولات)
- **البرمجة و Odoo و Python:** مشغلات كود حية + بناء المشاريع طوبة طوبة + مخططات معمارية + مقارنة الأخطاء الشائعة بالحل الصح.
- **اللغات (إنجليزي / ألماني / فرنسي):** دمج ما بين اللغتين عبر بطاقات `.bilingual-card` (الجملة الأجنبية على الشمال `dir="ltr"` مع زرار نطق صوتي فوري `data-speak-text` بـ Web Speech API بسرعة عادية وبطيئة، والشرح المصري على اليمين `dir="rtl"` مع أمثلة وجمل ومواقف حقيقية).
- **المقالات العلمية، الفيزياء، الرياضيات، والبطولات الرياضية:** جداول مقارنة منظمة، خرائط بطولة/تدفق تفاعلية، ومحاكيات بصرية تحول القوانين والأرقام لتجربة حية.

### 10. الهوية البصرية الهادئة المستوحاة من موقع Zapier (`templates/zapier-theme.css`)
- ألوان دافئة وهادئة جداً ومريحة للعين في القراءة الطويلة:
  - خلفية كريمي دافئة (`#FFFDF9`) ورملي هادئ (`#F7F3EB`).
  - لون التمييز الأساسي البرتقالي الدافئ الخاص بـ Zapier (`#FF4F00` مع خلفيات ناعمة `#FFF1EB`)، والأخضر الهادئ (`#1B7A4E`)، والأزرق الصافي (`#1D5BD6`).
  - خطوط عربية واضحة (`Cairo` و `IBM Plex Sans Arabic`) وخط كود احترافي (`JetBrains Mono`) مع حركات انتقال ناعمة (`fadeSlideUp`).

---

## 🛠️ خطوات التنفيذ القياسية عند تشغيل المهارة (Execution Runbook)

عندما يعطيك المستخدم أي مصدر (فيديو، رابط، كتاب، Documentation، كود، أو موضوع) ويطلب تحويله لموقع تفاعلي:

### الخطوة 1: إنشاء مجلد الفكرة المرقم تلقائياً في `~/Desktop/websites/`
شغّل سكريبت التهيئة لإنشاء المجلد بالتسلسل الصحيح (`001-...`, `002-...`) ونسخ ملفات التصميم والمحرك التفاعلي:
```bash
python3 .agents/skills/emad-web-explainer/scripts/init_website.py "<idea-slug>" --mode <spa|multipage> --source-type <type> --source-ref "<source>"
```

### الخطوة 2: استيعاب المصدر بالكامل وسحب الصور بالترتيب في `assets/`
- **لو رابط ويب أو Documentation أو مقال HTML:**
  شغّل سكريبت سحب الصور بالترتيب:
  ```bash
  python3 .agents/skills/emad-web-explainer/scripts/extract_assets.py "<url-or-html-path>" --project-dir "<created-project-dir>"
  ```
  واقرأ محتوى المصدر بالكامل (كل الصفحات/الأقسام المرتبطة).
- **لو فيديو (YouTube أو ملف محلي حتى لو 3 ساعات):**
  شغّل أداة استخراج النص الكامل واللقطات البصرية:
  ```bash
  python3 .agents/skills/emad-watch/scripts/watch.py "<video-source>" --detail balanced
  ```
  وانسخ لقطات الشاشة المهمة بالترتيب إلى `<created-project-dir>/assets/`.
- **لو كتاب PDF أو كود مشروع:**
  استخرج الفصول والرسومات والأكواد بالترتيب الكامل دون ترك أي جزء.

### الخطوة 3: بناء الموقع التفاعلي الشامل (`index.html` + `pages/*.html`)
- اعتمد على هيكل ومكونات [`examples/sample-interactive-page.html`](./examples/sample-interactive-page.html).
- تأكد أن **كل نقطة في المصدر الأصلي مشروحة بالكامل** بالعامية المصرية المباشرة:
  - مقطعة في قوائم `.chunk-list` مع هايلايت `<mark class="hl">`.
  - كل مصطلح إنجليزي داخل `<span class="en">...</span>` ومشروح معناه ووظيفته.
  - الصور المسحوبة في `assets/` موضوعة في مكانها السياقي الصحيح بالترتيب داخل `.figure-card`.
  - الأكواد الصغيرة القابلة للتشغيل موضوعة داخل `.live-runner` (Python Pyodide / HTML / Vue / JS).
  - الأكواد الكبيرة موضوعة داخل `.code-builder` مقسمة طوبة طوبة (`ليه؟ / إزاي؟ / البديل؟ / تجميع المشروع`).
  - كل قسم ينتهي بمحاكيات تفاعلية (`data-simulator`) وأسئلة وإجابات فورية (`.quiz-card`).

### الخطوة 4: التحقق الآلي من جودة الموقع (`verify_website.py`)
قبل تسليم النتيجة للمستخدم، شغّل سكريبت الفحص الإلزامي للتأكد من سلامة الترقيم، وجود كل الصور في `assets/`، ضبط اتجاهات `RTL/LTR`، ووجود العناصر التفاعلية:
```bash
python3 .agents/skills/emad-web-explainer/scripts/verify_website.py "<created-project-dir>"
```
ثم اعرض للمستخدم المسار الكامل للموقع (`~/Desktop/websites/NNN-<slug>/index.html`) وملخصاً سريعاً للأقسام التفاعلية التي تم بناؤها.

---

## 📚 مراجع وقوالب المهارة المدمجة (Bundled Files)

- [`templates/zapier-theme.css`](./templates/zapier-theme.css): نظام التصميم الكامل المستوحى من Zapier مع قواعد RTL/LTR Bidi والأنيميشن.
- [`templates/interactive-engine.js`](./templates/interactive-engine.js): المحرك التفاعلي (تشغيل Python عبر Pyodide، معاينة حية لـ Vue/HTML/CSS/JS، بانِي الكود طوبة طوبة، المحاكيات التفاعلية، النطق الصوتي للغات، والاختبارات الفورية).
- [`references/pedagogy-and-bidi-rules.md`](./references/pedagogy-and-bidi-rules.md): قواعد الشرح بالعامية المصرية، منع الجمود العلمي، وتنسيق RTL/LTR.
- [`references/code-and-domain-patterns.md`](./references/code-and-domain-patterns.md): قوالب الكود الحي، تقسيم المشاريع الكبيرة 1,000+ سطر، والتعامل مع الفيديوهات والتوثيق والكتب واللغات.
- [`examples/sample-interactive-page.html`](./examples/sample-interactive-page.html): صفحة HTML تفاعلية نموذجية شاملة جاهزة للتشغيل والمعاينة.
- [`scripts/init_website.py`](./scripts/init_website.py) · [`scripts/extract_assets.py`](./scripts/extract_assets.py) · [`scripts/verify_website.py`](./scripts/verify_website.py): أدوات السطر البرمجي للترقيم التلقائي في `~/Desktop/websites/`، سحب الصور بالترتيب، وفحص الموقع النهائي.
