// Google Docs main-world shim (runs in world: "MAIN", only on
// docs.google.com/document/*).
//
// Docs paints its editor on a canvas — the normal DOM has no selection or
// text. Docs keeps a hidden iframe (docs-texteventtarget-iframe) whose content
// document receives keyboard input and holds the selection for copy/paste.

const TAG = '__rovaiDocs';

function editorIframe(): HTMLIFrameElement | null {
  return document.querySelector('iframe.docs-texteventtarget-iframe');
}

function editorDoc(): Document | null {
  const iframe = editorIframe();
  try {
    return iframe?.contentDocument ?? null;
  } catch {
    return null;
  }
}

// --- Main-world helpers -----------------------------------------------------

function rovaiGetSelection(): string {
  const doc = editorDoc();
  try {
    return doc?.getSelection()?.toString() ?? '';
  } catch {
    return '';
  }
}

function rovaiWriteText(text: string): boolean {
  const doc = editorDoc();
  if (!doc || !text) return false;
  try {
    doc.body?.focus();
    const before = new InputEvent('beforeinput', {
      inputType: 'insertText',
      data: text,
      bubbles: true,
      cancelable: true,
    });
    return doc.dispatchEvent(before);
  } catch {
    return false;
  }
}

function rovaiFormatSelection(): boolean {
  return false; // requires the private Docs command surface — not reproducible
}

(window as unknown as Record<string, unknown>).__rovaiGetSelection = rovaiGetSelection;
(window as unknown as Record<string, unknown>).__rovaiWriteText = rovaiWriteText;
(window as unknown as Record<string, unknown>).__rovaiFormatSelection = rovaiFormatSelection;

// --- postMessage bridge to the isolated world -------------------------------

window.addEventListener('message', (event) => {
  const msg = event.data as {
    [TAG]?: boolean;
    id?: string;
    op?: string;
    args?: { text?: string };
  };
  if (!msg?.[TAG] || !msg.id || !msg.op) return;

  let result: unknown;
  let ok = true;
  try {
    switch (msg.op) {
      case 'getSelection':
        result = rovaiGetSelection();
        break;
      case 'writeText':
        result = rovaiWriteText(String(msg.args?.text ?? ''));
        break;
      case 'formatSelection':
        result = rovaiFormatSelection();
        break;
      default:
        ok = false;
        result = `unknown op: ${msg.op}`;
    }
  } catch (err) {
    ok = false;
    result = String(err);
  }

  window.postMessage({ [TAG]: true, reply: true, id: msg.id, ok, result }, '*');
});
