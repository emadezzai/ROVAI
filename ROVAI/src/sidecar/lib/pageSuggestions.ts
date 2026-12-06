// Page-aware quick suggestions for the empty state — what to ask about *this* page.

export type PageKind =
  | 'docs'
  | 'article'
  | 'video'
  | 'product'
  | 'code'
  | 'search'
  | 'generic';

export interface PageInfo {
  url?: string;
  title?: string;
  text?: string;
  hasVideo?: boolean;
}

export interface Suggestion {
  icon: string;
  label: string;
  prompt: string;
  wide?: boolean; // render full-width (used for the rotating "fun explanation" chip)
  /** Chip asks for page control (clicks/navigation) — needs browser tools. */
  action?: boolean;
}

export function classifyPage(info: PageInfo): PageKind {
  const url = (info.url || '').toLowerCase();
  const title = (info.title || '').toLowerCase();
  const text = (info.text || '').slice(0, 6000).toLowerCase();
  let host = '';
  try {
    host = new URL(info.url || '').hostname.replace(/^www\./, '');
  } catch {
    /* ignore */
  }

  if (
    (info.hasVideo && /watch|\/video\/|\/embed\//.test(url)) ||
    /(youtube\.com|youtu\.be|vimeo\.com)/.test(host)
  ) {
    return 'video';
  }
  if (
    /\/docs?\/|\/documentation\/|\/reference\/|readthedocs|developer\.|\.dev\/|\/guide\/|\/manual\//.test(
      url,
    ) ||
    /\bdocs?\b|documentation|api reference|developer guide|getting started/.test(title)
  ) {
    return 'docs';
  }
  if (
    (host === 'github.com' && /\/(blob|tree|pull|issues|commit)\//.test(url)) ||
    /(stackoverflow\.com|gitlab\.com|bitbucket\.org)/.test(host) ||
    /\.(js|ts|tsx|jsx|py|rs|go|java|kt|cpp|cc|c|rb|php|swift|sql)(\?|#|$)/.test(url)
  ) {
    return 'code';
  }
  if (
    /(amazon\.|ebay\.|aliexpress\.|noon\.com|jumia\.|souq\.|etsy\.)/.test(host) ||
    /\/dp\/|\/product\/|\/p\/|\/gp\/product\//.test(url) ||
    /\badd to cart\b|\bbuy now\b|\bin stock\b|أضف إلى (السلة|العربة)|السعر/i.test(text)
  ) {
    return 'product';
  }
  if (/[?&]q=|[?&]query=|\/search/.test(url) && /(google|bing|duckduckgo|yandex|brave)\./.test(host)) {
    return 'search';
  }
  if (
    /(medium\.com|substack\.com|dev\.to|blog\.|\.blog|news\.|nytimes|theverge|wired|bbc\.|cnn\.)/.test(
      host,
    ) ||
    /\/20\d\d\/\d\d\//.test(url) ||
    (text.length > 2500 && /\bmin read\b|posted on|by [A-Z]/i.test(text))
  ) {
    return 'article';
  }
  return 'generic';
}

type Pack = Record<PageKind, Suggestion[]>;

const EN: Pack = {
  docs: [
    { icon: 'doc', label: 'Summarize this documentation', prompt: 'Summarize this documentation page — the key concepts and how they fit together. Embed the relevant diagrams.' },
    { icon: 'compass', label: 'Give me a quick start', prompt: 'Give me a concise quick-start guide based on this page, with the essential steps and any diagrams.' },
    { icon: 'spark', label: 'Explain the key concepts', prompt: 'Explain the key concepts on this page in simple terms, using the page figures where helpful.' },
    { icon: 'doc', label: 'List the options / API here', prompt: 'List the APIs, commands, or options described on this page with a one-line description each.' },
  ],
  article: [
    { icon: 'doc', label: 'Summarize the takeaways', prompt: 'Summarize the key takeaways of this article as bullet points.' },
    { icon: 'spark', label: "What's the main argument?", prompt: 'What is the main argument or thesis of this article, and what evidence supports it?' },
    { icon: 'spark', label: 'Explain it simply', prompt: 'Explain the core ideas of this article simply, as if to someone new to the topic.' },
    { icon: 'search', label: 'Extract facts & numbers', prompt: 'Extract the key facts, statistics, names, and dates mentioned in this article.' },
  ],
  video: [
    { icon: 'play', label: 'Summarize this video', prompt: 'Summarize what this video covers based on the page (title, description, transcript if present). Embed the video.' },
    { icon: 'doc', label: 'Main points', prompt: 'List the main points this video makes.' },
    { icon: 'spark', label: 'Explain it simply', prompt: 'Explain what this video is about in simple terms.' },
    { icon: 'search', label: 'Key facts & names', prompt: 'Extract the key facts, names, and terms from this video page.' },
  ],
  product: [
    { icon: 'scale', label: 'Summarize this product', prompt: 'Summarize this product: what it is, key specs, and who it is for. Embed the product image.' },
    { icon: 'scale', label: 'Pros and cons', prompt: 'List the pros and cons of this product based on the page and reviews.' },
    { icon: 'scale', label: 'Is this a good price?', prompt: 'Is the price on this page reasonable for what you get? What should I compare it against?' },
    { icon: 'compass', label: 'Suggest alternatives', prompt: 'Suggest a few comparable alternatives to this product and how they differ.' },
  ],
  code: [
    { icon: 'code', label: 'Explain this code', prompt: 'Explain what the code on this page does, step by step.' },
    { icon: 'code', label: 'Spot possible bugs', prompt: 'Review the code on this page and point out possible bugs or edge cases.' },
    { icon: 'code', label: 'Summarize this file / repo', prompt: 'Summarize the purpose and structure of this file or repository.' },
    { icon: 'code', label: 'How do I use this?', prompt: 'Show me how to use this, with a minimal example.' },
  ],
  search: [
    { icon: 'search', label: 'Summarize the top results', prompt: 'Summarize the top results on this search page and what each one offers.' },
    { icon: 'spark', label: 'Which result fits best?', prompt: 'Based on my query, which of these results best answers it and why?' },
    { icon: 'doc', label: 'Compare the top 3', prompt: 'Compare the top 3 results on this page side by side.' },
    { icon: 'spark', label: 'Refine my search', prompt: 'Suggest better search terms for what I seem to be looking for.' },
  ],
  generic: [
    { icon: 'doc', label: 'Summarize this page', prompt: 'Summarize the main points and takeaways of this page. Embed the relevant page images.' },
    { icon: 'search', label: 'Extract key data', prompt: 'Extract the key facts, statistics, and dates on this page.' },
    { icon: 'spark', label: 'What can I do here?', prompt: 'What is this page for and what are the main things I can do on it?' },
    { icon: 'spark', label: 'Explain it simply', prompt: 'Explain what this page is about in simple terms.' },
  ],
};

const AR: Pack = {
  docs: [
    { icon: 'doc', label: 'لخّص هذه الوثائق', prompt: 'لخّص صفحة الوثائق هذه — المفاهيم الأساسية وكيف تترابط، وادمج الرسوم التوضيحية المناسبة.' },
    { icon: 'compass', label: 'ابدأ بسرعة', prompt: 'اعطني دليل بداية سريعة مختصر من هذه الصفحة بالخطوات الأساسية وأي رسوم توضيحية.' },
    { icon: 'spark', label: 'اشرح المفاهيم الأساسية', prompt: 'اشرح المفاهيم الأساسية في هذه الصفحة ببساطة، مستعيناً بصور الصفحة عند الحاجة.' },
    { icon: 'doc', label: 'اذكر الخيارات / الـ API', prompt: 'اذكر الأوامر أو الخيارات أو واجهات الـ API الموضحة في هذه الصفحة مع وصف سطر لكل منها.' },
  ],
  article: [
    { icon: 'doc', label: 'لخّص أهم الخلاصات', prompt: 'لخّص أهم خلاصات هذا المقال في نقاط.' },
    { icon: 'spark', label: 'ما الفكرة الرئيسية؟', prompt: 'ما الفكرة أو الأطروحة الرئيسية لهذا المقال، وما الأدلة التي تدعمها؟' },
    { icon: 'spark', label: 'اشرحه ببساطة', prompt: 'اشرح الأفكار الجوهرية لهذا المقال ببساطة لشخص جديد على الموضوع.' },
    { icon: 'search', label: 'استخرج الحقائق والأرقام', prompt: 'استخرج أهم الحقائق والإحصائيات والأسماء والتواريخ المذكورة في هذا المقال.' },
  ],
  video: [
    { icon: 'play', label: 'لخّص هذا الفيديو', prompt: 'لخّص ما يتناوله هذا الفيديو بناءً على الصفحة (العنوان والوصف والنص إن وُجد)، وادمج الفيديو.' },
    { icon: 'doc', label: 'أهم النقاط', prompt: 'اذكر أهم النقاط التي يطرحها هذا الفيديو.' },
    { icon: 'spark', label: 'اشرحه ببساطة', prompt: 'اشرح موضوع هذا الفيديو ببساطة.' },
    { icon: 'search', label: 'أهم الحقائق والأسماء', prompt: 'استخرج أهم الحقائق والأسماء والمصطلحات من صفحة هذا الفيديو.' },
  ],
  product: [
    { icon: 'scale', label: 'لخّص هذا المنتج', prompt: 'لخّص هذا المنتج: ما هو، وأهم المواصفات، ولمن هو مناسب. وادمج صورة المنتج.' },
    { icon: 'scale', label: 'المزايا والعيوب', prompt: 'اذكر مزايا وعيوب هذا المنتج بناءً على الصفحة والمراجعات.' },
    { icon: 'scale', label: 'هل السعر جيد؟', prompt: 'هل السعر في هذه الصفحة معقول مقابل ما تحصل عليه؟ وبماذا أقارنه؟' },
    { icon: 'compass', label: 'اقترح بدائل', prompt: 'اقترح بدائل مشابهة لهذا المنتج وكيف تختلف عنه.' },
  ],
  code: [
    { icon: 'code', label: 'اشرح هذا الكود', prompt: 'اشرح ماذا يفعل الكود في هذه الصفحة خطوة بخطوة.' },
    { icon: 'code', label: 'أخطاء محتملة', prompt: 'راجع الكود في هذه الصفحة وأشر إلى الأخطاء أو الحالات الحدّية المحتملة.' },
    { icon: 'code', label: 'لخّص هذا الملف / المستودع', prompt: 'لخّص غرض وبنية هذا الملف أو المستودع.' },
    { icon: 'code', label: 'كيف أستخدمه؟', prompt: 'أرِني كيف أستخدم هذا بمثال بسيط.' },
  ],
  search: [
    { icon: 'search', label: 'لخّص أفضل النتائج', prompt: 'لخّص أفضل النتائج في صفحة البحث هذه وماذا تقدّم كل منها.' },
    { icon: 'spark', label: 'أي نتيجة أنسب؟', prompt: 'بناءً على استفساري، أي نتيجة من هذه تجيبه بأفضل شكل ولماذا؟' },
    { icon: 'doc', label: 'قارن أفضل ٣', prompt: 'قارن بين أفضل ٣ نتائج في هذه الصفحة جنباً إلى جنب.' },
    { icon: 'spark', label: 'حسّن بحثي', prompt: 'اقترح كلمات بحث أفضل لما يبدو أنني أبحث عنه.' },
  ],
  generic: [
    { icon: 'doc', label: 'لخّص هذه الصفحة', prompt: 'لخّص أهم النقاط والخلاصات في هذه الصفحة، وادمج صور الصفحة المناسبة.' },
    { icon: 'search', label: 'استخرج أهم البيانات', prompt: 'استخرج أهم الحقائق والإحصائيات والتواريخ في هذه الصفحة.' },
    { icon: 'spark', label: 'ماذا أفعل هنا؟', prompt: 'ما الغرض من هذه الصفحة وما أهم ما يمكنني فعله فيها؟' },
    { icon: 'spark', label: 'اشرحها ببساطة', prompt: 'اشرح موضوع هذه الصفحة ببساطة.' },
  ],
};

// Rotating "explain it in a fun / plain way" prompts — one is mixed into every
// suggestion set so it stays varied.
const STYLE_EN: Suggestion[] = [
  { icon: 'spark', label: "Explain it like I'm 10", prompt: 'Explain this page as if to a curious 10-year-old — short sentences, no jargon.' },
  { icon: 'spark', label: 'Explain with everyday analogies', prompt: 'Explain this page using simple analogies from everyday life so it just clicks.' },
  { icon: 'spark', label: 'Explain it as a short story', prompt: 'Turn the main idea of this page into a short, plain-language story.' },
  { icon: 'spark', label: 'Explain it like a friend would', prompt: 'Explain this page the way you would casually tell a friend over coffee.' },
  { icon: 'spark', label: 'Give me a real-world metaphor', prompt: 'Give me one strong real-world metaphor that captures what this page is about, then unpack it.' },
  { icon: 'spark', label: 'Explain it with a bit of humor', prompt: 'Explain this page in a light, slightly funny way while keeping it accurate.' },
];

const STYLE_AR: Suggestion[] = [
  { icon: 'spark', label: 'اشرحها بالعامية المصرية', prompt: 'اشرح محتوى الصفحة دي بالعامية المصرية، بجُمل قصيرة ومن غير مصطلحات معقدة.' },
  { icon: 'spark', label: 'بسّطها بتشبيهات من الحياة', prompt: 'بسّط الصفحة دي باستخدام تشبيهات من الحياة اليومية عشان الفكرة توصل بسهولة.' },
  { icon: 'spark', label: 'احكيهالي كأنها قصة', prompt: 'حوّل الفكرة الأساسية في الصفحة دي لقصة قصيرة بأسلوب سهل.' },
  { icon: 'spark', label: 'زي ما تشرح لصاحبك على قهوة', prompt: 'اشرحلي الصفحة دي زي ما تكون بتحكي لصاحبك وانتو قاعدين على قهوة.' },
  { icon: 'spark', label: 'اشرحها لطفل عنده ١٠ سنين', prompt: 'اشرح الصفحة دي كأنك بتشرح لطفل فضولي عنده ١٠ سنين — بساطة وبدون تعقيد.' },
  { icon: 'spark', label: 'اديني تشبيه واقعي يقرّب الفكرة', prompt: 'اديني تشبيه واقعي قوي يلخّص فكرة الصفحة دي، وبعدين فكّكه بالتفصيل.' },
  { icon: 'spark', label: 'اشرحها بأسلوب خفيف وساخر', prompt: 'اشرح الصفحة دي بأسلوب خفيف وفيه شوية سخرية بس يفضل دقيق.' },
];

let lastStyleIdx = -1;
function pickStyle(locale: 'en' | 'ar'): Suggestion {
  const pool = locale === 'ar' ? STYLE_AR : STYLE_EN;
  let i = Math.floor(Math.random() * pool.length);
  if (i === lastStyleIdx) i = (i + 1) % pool.length; // avoid immediate repeat
  lastStyleIdx = i;
  return { ...pool[i], wide: true };
}

export function suggestionsFor(
  kind: PageKind,
  locale: 'en' | 'ar',
  title?: string,
): Suggestion[] {
  const pack = locale === 'ar' ? AR : EN;
  const base = pack[kind] || pack.generic;
  const name = (title || '').replace(/\s+/g, ' ').trim().slice(0, 60);

  let list = base;
  if (name) {
    // Personalise the first (summarize-style) suggestion with the page title.
    const first = { ...base[0] };
    first.prompt =
      locale === 'ar'
        ? `${first.prompt}\n(الصفحة: "${name}")`
        : `${first.prompt}\n(Page: "${name}")`;
    list = [first, ...base.slice(1)];
  }

  // Keep 3 page-specific chips + 1 rotating "explain it in a fun/plain way" chip.
  return [...list.slice(0, 3), pickStyle(locale)];
}
