# أنماط الكود البرمجي وتفكيك المصادر المتنوعة (Code & Domain Patterns)

يوضح هذا المرجع كيف يتعامل `emad-web-explainer` مع الأكواد البرمجية (الصغيرة القابلة للتشغيل في المتصفح vs المشاريع الضخمة 1,000+ سطر) ومع كل نوع من أنواع المصادر.

---

## 1. القاعدة الحاسمة للأكواد البرمجية (Two Code Modes)

### الحالة الأولى: كود ينفع يشتغل جوة المتصفح (`Live Browser Sandbox`)
إذا كان الدرس يشرح كوداً يمكن تشغيله أو معاينته داخل المتصفح مثل:
- **Python** (حسابات، هياكل بيانات، خوارزميات، معالجة نصوص) -> يعمل مباشرة عبر **Pyodide WebAssembly** المدمج في `interactive-engine.js`!
- **HTML / CSS / ألوان / Flexbox / Grid / Animations** -> يعمل مباشرة في معاينة حية (`iframe.live-preview-iframe`) مع إمكانية التعديل الفوري.
- **JavaScript / DOM / Vue.js / React (CDN)** -> يعمل مباشرة في المتصفح ويجربه المستخدم بيده.

**قالب HTML الجاهز للتشغيل الحي (`Live Runner`):**
```html
<!-- مثال 1: Python شغال لايف في المتصفح عبر Pyodide -->
<div class="live-runner" data-lang="python" data-fallback-output="إجمالي الفاتورة بعد الخصم: 850.0 جنيه">
  <div class="live-runner-header">
    <div>
      <span class="pill-badge green">▶ جرب بنفسك لايف (Python في المتصفح)</span>
      <strong style="margin-right:0.5rem">عدّل الأرقام واضغط تشغيل وشوف النتيجة فوراً</strong>
    </div>
    <div>
      <button type="button" class="btn sage" data-run-code>▶ شغّل الكود (Run)</button>
      <button type="button" class="btn" data-reset-code>↺ رجّع الأصلي</button>
    </div>
  </div>
  <div class="live-runner-grid">
    <textarea class="live-editor" spellcheck="false">def calc_invoice(price, discount_pct):
    discount = price * (discount_pct / 100)
    return price - discount

total = calc_invoice(1000, 15)
print(f"إجمالي الفاتورة بعد الخصم: {total} جنيه")</textarea>
    <pre class="live-output-pane">اضغط على «▶ شغّل الكود» عشان تشوف الناتج هنا...</pre>
  </div>
</div>

<!-- مثال 2: Vue.js / ألوان / HTML-CSS شغال لايف في المتصفح -->
<div class="live-runner" data-lang="vue">
  <div class="live-runner-header">
    <div>
      <span class="pill-badge orange">🎨 معمل ألوان وتفاعل حي (Vue / HTML / CSS)</span>
      <strong style="margin-right:0.5rem">غيّر اللون أو الكود وشوف النتيجة على الشمال</strong>
    </div>
    <div>
      <button type="button" class="btn primary" data-run-code>🔄 تحديث المعاينة</button>
      <button type="button" class="btn" data-reset-code>↺ رجّع الأصلي</button>
    </div>
  </div>
  <div class="live-runner-grid">
    <textarea class="live-editor" spellcheck="false">&lt;!DOCTYPE html&gt;
&lt;html dir="rtl"&gt;
&lt;body style="font-family:sans-serif;padding:16px;background:#FFFDF9"&gt;
  &lt;label&gt;اختار درجة اللون:&lt;/label&gt;
  &lt;input type="color" id="picker" value="#FF4F00" oninput="box.style.background=this.value"&gt;
  &lt;div id="box" style="margin-top:12px;padding:24px;border-radius:12px;background:#FF4F00;color:#fff;font-weight:bold;text-align:center"&gt;
    صندوق متفاعل لايف!
  &lt;/div&gt;
&lt;/body&gt;
&lt;/html&gt;</textarea>
    <iframe class="live-preview-iframe" title="Live Preview"></iframe>
  </div>
</div>
```

---

### الحالة الثانية: كود كبير جداً أو لا يعمل داخل المتصفح (مثلاً 1,000 سطر كود، مشروع كامل، Odoo Backend، إلخ)
**تحذير صارم:** ممنوع منعاً باتاً وضع صفحتين أو ثلاث صفحات كود (أو 1,000 سطر) دفعة واحدة مع شرح سطرين!

بدلاً من ذلك، استخدم **بانِي المشاريع التفاعلي طوبة طوبة (`.code-builder`)**:
1. قسّم المشروع الكبير إلى **طوبات منطقية متتالية (Block 1 -> Block 2 -> ... -> Block N)**.
2. في كل طوبة، يشرح الودجت التفاعلي في 3 تبويبات:
   - **🎯 ليه وإزاي بيشتغل؟ (`why-how`):** ليه كتبنا الجزء ده بالذات؟ وإزاي بيشتغل خطوة بخطوة بالعامية المصرية؟
   - **🔄 البديل (`alternative`):** لو مكناش عملنا كده، كان إيه البديل المتاح؟ وليه الطريقة دي أنضف أو أسرع؟
   - **🧱 تجميع المشروع (`assembled`):** يعرض الكود متجمعاً من أول طوبة 1 لحد الطوبة الحالية، مع تمييز السطور الجديدة باللون البرتقالي حتى يرى القارئ المشروع وهو يكبر أمام عينه طوبة فوق طوبة حتى يكتمل الـ 1,000 سطر في النهاية!

**قالب HTML الجاهز لـ بانِي الكود طوبة طوبة (`Code Builder`):**
```html
<div class="code-builder">
  <div class="code-builder-header">
    <div>
      <span class="pill-badge orange">🧱 بناء المشروع طوبة طوبة (Step-by-Step Builder)</span>
      <h3 style="margin-top:0.35rem;font-weight:800">بناء موديل حجز العيادات في <span class="en">Odoo 18</span> من الصفر للاحتراف</h3>
    </div>
    <div style="display:flex;gap:0.5rem">
      <button type="button" class="btn" data-builder-prev>→ الطوبة السابقة</button>
      <button type="button" class="btn primary" data-builder-next>الطوبة الجاية ←</button>
      <button type="button" class="btn" data-builder-copy>📋 انسخ المشروع كامل</button>
    </div>
  </div>

  <!-- أزرار التنقل بين الطوبات -->
  <div class="block-stepper"></div>

  <div class="code-builder-body">
    <!-- يمين: الشرح التفاعلي (ليه / إزاي / البديل / التجميع) -->
    <div class="builder-explanation-pane">
      <div class="builder-subtabs">
        <button type="button" class="builder-subtab active" data-subtab="why-how">💡 ليه وإزاي بتشتغل؟</button>
        <button type="button" class="builder-subtab" data-subtab="alternative">🔄 لو فيه بديل كنا عملنا إيه؟</button>
        <button type="button" class="builder-subtab" data-subtab="assembled">🧱 تجميع الكود لحد هنا</button>
      </div>
      <div class="builder-explanation-content"></div>
    </div>

    <!-- شمال: الكود البرمجي من الشمال لليمين -->
    <div class="builder-code-pane" dir="ltr">
      <div class="builder-code-toolbar">
        <span class="builder-code-title">models/clinic_booking.py</span>
        <span>Python / Odoo 18 ORM</span>
      </div>
      <pre class="builder-code-pre"></pre>
    </div>
  </div>

  <!-- بيانات الطوبات بصيغة JSON -->
  <script type="application/json" class="builder-data">
  [
    {
      "title": "تعريف الموديل والجدول",
      "file": "models/clinic_booking.py",
      "why": "قبل ما نحفظ أي حجز مريض، لازم نعرف <span class='en'>Odoo ORM</span> إن فيه جدول جديد في الداتابيز اسمه <span class='en'>clinic.booking</span> ونورث خاصية الشات والتتبع <span class='en'>mail.thread</span>.",
      "steps": [
        "استدعينا <span class='en'>models, fields, api</span> من مكتبة <span class='en'>odoo</span>.",
        "عرفنا <span class='en'>_name = 'clinic.booking'</span> وده اللي بيتحول لجدول <span class='en'>clinic_booking</span> في <span class='en'>PostgreSQL</span>.",
        "ورثنا <span class='en'>mail.thread</span> عشان يظهر سجل التغييرات (<span class='en'>Chatter</span>) تحت كل حجز تلقائياً."
      ],
      "alternative": "كان ممكن منورثش <span class='en'>mail.thread</span> ونعمل جدول تاريخ تعديلات بإيدينا، بس ده هيضيع وقتك ويعيد اختراع العجلة لأن أودو بيديهولك جاهز بسطر واحد.",
      "code": "from odoo import models, fields, api\nfrom odoo.exceptions import ValidationError\n\nclass ClinicBooking(models.Model):\n    _name = 'clinic.booking'\n    _description = 'Clinic Patient Booking'\n    _inherit = ['mail.thread', 'mail.activity.mixin']"
    },
    {
      "title": "حقول الحجز وحساب الإجمالي",
      "file": "models/clinic_booking.py",
      "why": "دلوقتي محتاجين نربط الحجز بالمريض والدكتور، ونخلي السيستم يحسب السعر النهائي لوحده أول ما الدكتور أو الخصم يتغير.",
      "steps": [
        "حقل <span class='en'>patient_id</span> من نوع <span class='en'>Many2one</span> بيربط الحجز بجدول العملاء <span class='en'>res.partner</span>.",
        "حقل <span class='en'>total_amount</span> محسوب تلقائياً بدالة <span class='en'>_compute_total</span> مع <span class='en'>store=True</span> عشان يتخزن في الداتابيز ونقدر نعمل بيه تقارير سريعة."
      ],
      "alternative": "البديل إننا نحسب الإجمالي بـ <span class='en'>@api.onchange</span> بس، وساعتها لو حجز اتعمل من <span class='en'>API</span> أو كود خلفي الحقل مش هيتحسب! عشان كده <span class='en'>@api.depends</span> مع <span class='en'>compute</span> هو الصح.",
      "code": "    patient_id = fields.Many2one('res.partner', string='Patient', required=True, tracking=True)\n    fee = fields.Float(string='Consultation Fee', default=500.0)\n    discount = fields.Float(string='Discount (%)', default=0.0)\n    total_amount = fields.Float(string='Total', compute='_compute_total', store=True)\n\n    @api.depends('fee', 'discount')\n    def _compute_total(self):\n        for rec in self:\n            rec.total_amount = rec.fee * (1.0 - (rec.discount / 100.0))"
    }
  ]
  </script>
</div>
```

---

## 2. التعامل مع أنواع المصادر المختلفة (Source-Specific Playbooks)

### أ. الفيديوهات الطويلة (مثلاً فيديو ساعة إلى 3 ساعات أو كورس كامل)
1. استخرج الـ Transcript الكامل والـ Keyframes البصرية باستخدام أدوات الفيديو (`yt-dlp` / `ffmpeg` أو سكريبتات `emad-watch`) واحفظ اللقطات المهمة داخل `assets/`.
2. قسّم الفيديو حسب المحطات الزمنية والأفكار إلى أقسام/تبويبات منظمة داخل الموقع، مع ذكر التوقيت الزمني (`⏱️ [01:15:20]`) لكل فكرة.
3. اشرح **نفس أمثلة المحاضر ونفس الكود ونفس التريكات بالكامل** بحيث يغني الموقع 100% عن مشاهدة الفيديو.

### ب. التوثيق الرسمي الكبير (Official Documentation Rebuild)
1. شغّل `python3 scripts/extract_assets.py "<doc-url>" --project-dir "<project-dir>"` لسحب جميع الصور والرسومات التوضيحية بنفس ترتيب ورودها في التوثيق.
2. لا تقم بنسخ التوثيق حرفياً (No Blind Clone)؛ إذا كان التوثيق يضع فيديو وتحته كلام يكرر نفس الفيديو أو فقرات إنشائية مكررة، قم بـ **إعادة الهيكلة (Restructure)** لاستخلاص كل معلومة وكل إعداد وكل مثال بوضوح مباشر، مع وضع الصور المسحوبة في أماكنها الصحيحة بالترتيب.

### ج. الكتب (Books / PDFs)
1. استخدم وضع **Multi-Page (`--mode multipage`)** للكتب الكبيرة: `index.html` هو الفهرس التفاعلي ولوحة متابعة التقدم، وداخل `pages/` صفحة تفاعلية مستقلة لكل فصل (`001-chapter-1.html`, `002-chapter-2.html`...).
2. استخرج صور ورسومات الكتاب في `assets/` واشرح كل فصل بنفس ترتيب الكتاب ونفس أمثلته بعمق تفاعلي كامل.

### د. كورسات اللغات (إنجليزي / ألماني / فرنسي) والمحتوى العلمي أو الرياضي/البطولات
- **للغات:** استخدم `.bilingual-card` لدمج اللغتين (الجملة الأجنبية على اليسار من الشمال لليمين + زرار نطق صوتي `data-speak-text` بـ Web Speech API، والشرح المصري على اليمين من اليمين للشمال: المعنى الحقيقي، النطق، القاعدة من غير عقد، وأمثلة مواقف حقيقية).
- **للبطولات / المقالات العلمية / الطبية / الفيزيائية:** استخدم الجداول المقارنة، الخرائط الزمنية الرأسية (`Mermaid TD`), والمحاكيات التفاعلية (`data-simulator`) التي تحول الأرقام أو القواعد العلمية إلى حركة بصرية يفهمها القارئ في ثوانٍ.
