#!/usr/bin/env node
// Generates src/background/llm/providers/{catalog,factories}.generated.ts from the installed
// AI SDK provider packages. Run `node scripts/gen-provider-catalog.mjs` after changing deps,
// `--check` fails when the committed files are stale (CI / verify).
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const sharedDir = path.join(root, 'src/shared/providers');
const bgDir = path.join(root, 'src/background/llm/providers');
const allow = JSON.parse(fs.readFileSync(path.join(sharedDir, 'providers.allowlist.json'), 'utf8'));

const KINDS = [
  ['language', 'languageModel'],
  ['image', 'imageModel'],
  ['speech', 'speechModel'],
  ['transcription', 'transcriptionModel'],
  ['embedding', 'embeddingModel'],
  ['video', 'videoModel'],
  ['reranking', 'rerankingModel'],
];
const SECRET_RE = /(api.?key|token|secret|password|credential|accesskey)/i;
const SKIP_FIELDS = new Set(['fetch', 'webSocket', 'generateId', 'name', 'batchResultDownloads']);

const entries = [
  ...allow.firstParty.map((p) => ({ id: p, npm: `@ai-sdk/${p}` })),
  ...allow.community.map((c) => ({ id: c.id, npm: c.npm, factory: c.factory, probeModel: c.probeModel, methods: c.methods })),
].map((e) => ({ ...e, entry: allow.entries?.[e.id] ?? e.npm }));

function pkgTypesFile(npm, entry = npm) {
  // Not every package exports ./package.json, so locate the folder under node_modules directly.
  const dir = path.join(root, 'node_modules', ...npm.split('/'));
  const pj = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  const sub = entry === npm ? '.' : `./${entry.slice(npm.length + 1)}`;
  const exp = pj.exports?.[sub];
  if (sub !== '.') {
    const t = typeof exp === 'object' ? exp.types : undefined;
    return { dir, version: pj.version, types: path.join(dir, t ?? 'dist/index.d.ts') };
  }
  const types = pj.types || (typeof exp === 'object' && exp.types) || 'dist/index.d.ts';
  return { dir, version: pj.version, types: path.join(dir, typeof types === 'string' ? types : 'dist/index.d.ts') };
}

function stringLiterals(type, checker, out = new Set(), depth = 0) {
  if (depth > 4) return out;
  if (type.isStringLiteral()) out.add(type.value);
  else if (type.isUnion()) type.types.forEach((t) => stringLiterals(t, checker, out, depth + 1));
  return out;
}

function fieldFromSymbol(sym, checker, decl) {
  const name = sym.getName();
  if (SKIP_FIELDS.has(name)) return null;
  const type = checker.getTypeOfSymbolAtLocation(sym, decl);
  const parts = type.isUnion() ? type.types : [type];
  const nonNull = parts.filter((t) => !(t.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null)));
  let kind = null;
  for (const t of nonNull) {
    if (t.flags & ts.TypeFlags.StringLike) kind = kind ?? 'string';
    else if (t.flags & ts.TypeFlags.NumberLike) kind = kind ?? 'number';
    else if (t.flags & ts.TypeFlags.BooleanLike) kind = kind ?? 'boolean';
    else if (checker.typeToString(t).startsWith('Record<string, string')) kind = kind ?? 'record';
    else if (t.getCallSignatures().length > 0) {
      /* a callback (Resolvable<T> resolves via the string member of the union) */
    }
  }
  if (!kind) return null;
  // Docs are shown in settings; endpoint URLs and header names stay out of UI bundles (005 guard).
  const doc = ts
    .displayPartsToString(sym.getDocumentationComment(checker))
    .replace(/`?https?:\/\/[^\s`)]+`?/g, 'the default URL')
    .replace(/`?x-api-key`?/gi, 'an API key header')
    .replace(/\s+/g, ' ')
    .trim();
  return {
    name,
    type: kind,
    required: !(sym.flags & ts.SymbolFlags.Optional),
    secret: kind === 'string' && SECRET_RE.test(name),
    doc: doc.slice(0, 280),
  };
}

const catalog = [];
const skipped = [];
for (const e of entries) {
  let info;
  try {
    info = pkgTypesFile(e.npm, e.entry);
  } catch {
    skipped.push({ npm: e.npm, reason: 'not installed' });
    continue;
  }
  const mod = await import(e.entry);
  const factoryName = e.factory || Object.keys(mod).find((k) => /^create[A-Z]/.test(k));
  if (!factoryName || typeof mod[factoryName] !== 'function') {
    skipped.push({ npm: e.npm, reason: 'no create* factory export' });
    continue;
  }

  // Capability = a model of that kind can actually be constructed (unsupported kinds throw).
  let probe;
  try {
    probe = mod[factoryName]({ apiKey: 'probe', baseURL: 'https://probe.invalid/v1', accountId: 'probe' });
  } catch (err) {
    skipped.push({ npm: e.npm, reason: `factory threw with a bare apiKey: ${String(err.message).slice(0, 80)}` });
    continue;
  }
  const kinds = [];
  const methodFor = (kind, dflt) => e.methods?.[kind] ?? dflt;
  for (const [kind, dflt] of KINDS) {
    const method = methodFor(kind, dflt);
    try {
      if (typeof probe[method] === 'function' && probe[method](e.probeModel || 'probe-model')) kinds.push(kind);
    } catch { /* unsupported kind */ }
  }

  // Types: settings of the factory + literal model ids per kind.
  const program = ts.createProgram([info.types], {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
    skipLibCheck: true, strict: true, noEmit: true,
  });
  const checker = program.getTypeChecker();
  const sf = program.getSourceFile(info.types);
  const modSym = checker.getSymbolAtLocation(sf);
  const exportsList = modSym ? checker.getExportsOfModule(modSym) : [];
  const factorySym = exportsList.find((s) => s.getName() === factoryName);
  const settings = [];
  const knownModels = {};
  if (factorySym) {
    const factoryType = checker.getTypeOfSymbolAtLocation(factorySym, factorySym.declarations[0]);
    const sig = factoryType.getCallSignatures()[0];
    if (sig) {
      const p0 = sig.getParameters()[0];
      if (p0) {
        const pt = checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(p0, p0.declarations[0]));
        for (const prop of pt.getProperties()) {
          const f = fieldFromSymbol(prop, checker, prop.declarations[0]);
          if (f) settings.push(f);
        }
      }
      const ret = sig.getReturnType();
      for (const [kind, dflt] of KINDS) {
        if (!kinds.includes(kind)) continue;
        const m = ret.getProperty(methodFor(kind, dflt));
        if (!m) continue;
        const mt = checker.getTypeOfSymbolAtLocation(m, m.declarations[0]);
        const ms = mt.getCallSignatures()[0];
        const arg = ms?.getParameters()[0];
        if (!arg) continue;
        const lits = [...stringLiterals(checker.getTypeOfSymbolAtLocation(arg, arg.declarations[0]), checker)].sort();
        if (lits.length) knownModels[kind] = lits;
      }
    }
  }
  if (settings.length === 0) {
    // Types too indirect to read: fall back to the three settings every provider documents.
    settings.push(
      { name: 'apiKey', type: 'string', required: false, secret: true, doc: 'API key for authenticating requests.' },
      { name: 'baseURL', type: 'string', required: false, secret: false, doc: 'Base URL for the API calls.' },
      { name: 'headers', type: 'record', required: false, secret: false, doc: 'Custom headers to include in the requests.' },
    );
  }
  for (const [kind, models] of Object.entries(allow.extraKinds?.[e.id] ?? {})) {
    if (!kinds.includes(kind)) kinds.push(kind);
    knownModels[kind] = models;
  }
  settings.sort((a, b) => Number(b.required) - Number(a.required) || a.name.localeCompare(b.name));
  catalog.push({
    id: e.id,
    npm: e.npm,
    entry: e.entry,
    version: info.version,
    factory: factoryName,
    kinds,
    ...(e.methods ? { methods: e.methods } : {}),
    settings,
    knownModels,
    docsUrl: `https://ai-sdk.dev/providers/${e.npm.startsWith('@ai-sdk/') ? 'ai-sdk-providers' : 'community-providers'}/${e.id}`,
  });
}

const ident = (id) => 'p_' + id.replace(/[^a-zA-Z0-9]/g, '_');
const header = '// GENERATED by scripts/gen-provider-catalog.mjs — do not edit. Run `node scripts/gen-provider-catalog.mjs`.\n';
const catalogTs =
  header +
  `import type { CatalogProvider } from './types';\n\nexport const CATALOG: CatalogProvider[] = ${JSON.stringify(catalog, null, 2)};\n\n` +
  `export const CATALOG_SKIPPED: { npm: string; reason: string }[] = ${JSON.stringify(skipped, null, 2)};\n`;
const factoriesTs =
  header +
  catalog.map((c) => `import { ${c.factory} as ${ident(c.id)} } from '${c.entry}';`).join('\n') +
  `\n\n// eslint-disable-next-line @typescript-eslint/no-explicit-any\nexport const FACTORIES: Record<string, (settings: any) => unknown> = {\n` +
  catalog.map((c) => `  '${c.id}': ${ident(c.id)},`).join('\n') +
  `\n};\n`;

const files = {
  [path.join(sharedDir, 'catalog.generated.ts')]: catalogTs,
  [path.join(bgDir, 'factories.generated.ts')]: factoriesTs,
};
if (process.argv.includes('--check')) {
  let stale = false;
  for (const [f, text] of Object.entries(files)) {
    const cur = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
    if (cur !== text) { console.error(`STALE: ${path.relative(root, f)}`); stale = true; }
  }
  process.exit(stale ? 1 : 0);
}
for (const [f, text] of Object.entries(files)) fs.writeFileSync(f, text);
console.log(`catalog: ${catalog.length} providers, skipped ${skipped.length}`);
for (const s of skipped) console.log(`  skipped ${s.npm}: ${s.reason}`);
