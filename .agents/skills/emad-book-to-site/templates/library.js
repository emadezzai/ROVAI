/* emad-book-to-site library home: folders (drag and drop), search, tag filter, per-book progress (same origin, one port).
   Folder layout is shared by every browser through /api/state?key=_library and falls back to localStorage.
   An item starts in the folder its manifest names (data-folder); moving it records the reader's choice. */
(function () {
  'use strict';
  var shelf = document.querySelector('.shelf');
  var cards = [].slice.call(document.querySelectorAll('.book-card'));
  var kindChips = [].slice.call(document.querySelectorAll('.kind-chip'));
  var chips = [].slice.call(document.querySelectorAll('.tag-chip'));
  var tagBtn = document.querySelector('.tag-picker-btn');
  var tagClear = document.querySelector('.tag-clear');
  var tagPanel = document.querySelector('.tag-panel');
  var tagSearch = document.querySelector('.tag-filter-input');
  var search = document.querySelector('.library-search');
  var empty = document.querySelector('.library-empty');
  var grid = document.querySelector('.folder-grid');
  var crumbs = document.querySelector('.folder-crumbs');
  var tools = document.querySelector('.folder-tools');
  var LAYOUT_KEY = '_library';
  var LOCAL_KEY = 'emad_library_layout';
  var activeTag = '';
  var activeKind = '';
  var openFolder = '';
  var totalTags = Math.max(0, chips.length - 1);
  var layout = { folders: [], place: {}, deleted: [] };

  function slug(name) {
    return 'f-' + (name || '').trim().toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, '-').replace(/^-+|-+$/g, '') || 'f-' + Date.now();
  }

  function normalize(raw) {
    var l = raw && typeof raw === 'object' ? raw : {};
    return {
      folders: Array.isArray(l.folders) ? l.folders.filter(function (f) { return f && f.id && f.name; }) : [],
      place: l.place && typeof l.place === 'object' ? l.place : {},
      deleted: Array.isArray(l.deleted) ? l.deleted : [],
    };
  }

  function readLocal() {
    try { return normalize(JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}')); } catch (_) { return normalize({}); }
  }

  function save() {
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(layout)); } catch (_) {}
    fetch('/api/state?key=' + LAYOUT_KEY, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(layout) }).catch(function () {});
  }

  /* Folders = the reader's folders + folders that manifests ask for (unless the reader deleted them). */
  function folders() {
    var out = layout.folders.slice();
    var ids = out.map(function (f) { return f.id; });
    cards.forEach(function (c) {
      var name = c.getAttribute('data-folder');
      if (!name) return;
      var id = slug(name);
      if (ids.indexOf(id) === -1 && layout.deleted.indexOf(id) === -1) { out.push({ id: id, name: name }); ids.push(id); }
    });
    return out;
  }

  function placeOf(c) {
    var pid = c.getAttribute('data-pid');
    if (Object.prototype.hasOwnProperty.call(layout.place, pid)) return layout.place[pid] || '';
    var name = c.getAttribute('data-folder');
    var id = name ? slug(name) : '';
    return id && layout.deleted.indexOf(id) === -1 ? id : '';
  }

  function folderById(id) {
    return folders().filter(function (f) { return f.id === id; })[0] || null;
  }

  function move(pid, folderId) {
    layout.place[pid] = folderId || '';
    var f = folderById(folderId);
    if (f && !layout.folders.some(function (x) { return x.id === f.id; })) layout.folders.push(f);
    save();
    render();
  }

  function createFolder(name, thenMovePid) {
    name = (name || '').trim();
    if (!name) return;
    var id = slug(name);
    layout.deleted = layout.deleted.filter(function (d) { return d !== id; });
    if (!layout.folders.some(function (f) { return f.id === id; })) layout.folders.push({ id: id, name: name });
    if (thenMovePid) layout.place[thenMovePid] = id;
    save();
    render();
  }

  function deleteFolder(id) {
    cards.forEach(function (c) { if (placeOf(c) === id) layout.place[c.getAttribute('data-pid')] = ''; });
    layout.folders = layout.folders.filter(function (f) { return f.id !== id; });
    if (layout.deleted.indexOf(id) === -1) layout.deleted.push(id);
    openFolder = '';
    save();
    render();
  }

  function renameFolder(id, name) {
    name = (name || '').trim();
    var f = folderById(id);
    if (!f || !name) return;
    var kept = layout.folders.filter(function (x) { return x.id === id; })[0];
    if (kept) kept.name = name; else layout.folders.push({ id: id, name: name });
    save();
    render();
  }

  /* ---- drag and drop ---- */
  function dropTarget(el, folderId) {
    el.addEventListener('dragover', function (e) { e.preventDefault(); el.classList.add('drop-over'); });
    el.addEventListener('dragleave', function () { el.classList.remove('drop-over'); });
    el.addEventListener('drop', function (e) {
      e.preventDefault();
      el.classList.remove('drop-over');
      var pid = e.dataTransfer.getData('text/x-library-item') || e.dataTransfer.getData('text/plain');
      if (pid && cards.some(function (c) { return c.getAttribute('data-pid') === pid; })) move(pid, folderId);
    });
  }

  cards.forEach(function (c) {
    c.setAttribute('draggable', 'true');
    c.addEventListener('dragstart', function (e) {
      e.dataTransfer.setData('text/x-library-item', c.getAttribute('data-pid'));
      e.dataTransfer.setData('text/plain', c.getAttribute('data-pid'));
      e.dataTransfer.effectAllowed = 'move';
      document.body.classList.add('dragging-item');
    });
    c.addEventListener('dragend', function () { document.body.classList.remove('dragging-item'); });
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card-move';
    btn.textContent = 'نقل';
    btn.setAttribute('aria-haspopup', 'true');
    btn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); openMoveMenu(c, btn); });
    c.querySelector('.book-cover').appendChild(btn);
  });

  var menu = document.createElement('div');
  menu.className = 'move-menu';
  menu.hidden = true;
  document.body.appendChild(menu);
  document.addEventListener('click', function (e) { if (!menu.hidden && !menu.contains(e.target)) menu.hidden = true; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') menu.hidden = true; });

  function openMoveMenu(card, anchor) {
    var pid = card.getAttribute('data-pid');
    var here = placeOf(card);
    menu.innerHTML = '';
    var title = document.createElement('div');
    title.className = 'move-menu-title';
    title.textContent = 'انقل الكتاب ده إلى:';
    menu.appendChild(title);
    [{ id: '', name: 'المكتبة (برّه أي مجلد)' }].concat(folders()).forEach(function (f) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = f.name;
      b.disabled = f.id === here;
      b.addEventListener('click', function () { menu.hidden = true; move(pid, f.id); });
      menu.appendChild(b);
    });
    var input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'أو اكتب اسم مجلد جديد واضغط Enter';
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { menu.hidden = true; createFolder(input.value, pid); } });
    menu.appendChild(input);
    var r = anchor.getBoundingClientRect();
    menu.style.top = (window.scrollY + r.bottom + 6) + 'px';
    menu.style.left = Math.max(8, Math.min(window.innerWidth - 268, window.scrollX + r.left - 200)) + 'px';
    menu.hidden = false;
  }

  /* ---- folders bar ---- */
  function render() {
    var list = folders();
    var filtering = !!(activeTag || activeKind || (search && search.value.trim()));
    if (openFolder && !folderById(openFolder)) openFolder = '';
    if (grid) {
      grid.innerHTML = '';
      grid.hidden = filtering || !!openFolder;
      list.forEach(function (f) {
        var inside = cards.filter(function (c) { return placeOf(c) === f.id; });
        var tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'folder-tile';
        tile.setAttribute('data-folder-id', f.id);
        var names = inside.slice(0, 3).map(function (c) { return (c.querySelector('.cover-title') || {}).textContent || ''; });
        tile.innerHTML = '<span class="folder-tab"></span><span class="folder-name"></span><span class="folder-count"></span><span class="folder-peek"></span>';
        tile.querySelector('.folder-name').textContent = f.name;
        tile.querySelector('.folder-count').textContent = inside.length + (inside.length === 1 ? ' عنصر' : ' عناصر');
        tile.querySelector('.folder-peek').textContent = names.join(' · ');
        tile.addEventListener('click', function () { openFolder = f.id; setHash(); render(); });
        dropTarget(tile, f.id);
        grid.appendChild(tile);
      });
    }
    if (crumbs) {
      var cur = folderById(openFolder);
      crumbs.innerHTML = '';
      var home = document.createElement('button');
      home.type = 'button';
      home.className = 'crumb';
      home.textContent = 'كل المكتبة';
      home.addEventListener('click', function () { openFolder = ''; setHash(); render(); });
      dropTarget(home, '');
      crumbs.appendChild(home);
      if (cur && !filtering) {
        var sep = document.createElement('span');
        sep.className = 'crumb-sep';
        sep.textContent = '/';
        crumbs.appendChild(sep);
        var name = document.createElement('span');
        name.className = 'crumb-current';
        name.textContent = cur.name;
        crumbs.appendChild(name);
        var ren = document.createElement('button');
        ren.type = 'button';
        ren.className = 'btn';
        ren.textContent = 'غيّر الاسم';
        ren.addEventListener('click', function () {
          var input = document.createElement('input');
          input.type = 'text';
          input.className = 'folder-input';
          input.value = cur.name;
          input.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') renameFolder(cur.id, input.value);
            if (e.key === 'Escape') render();
          });
          name.replaceWith(input);
          input.focus();
        });
        var del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn';
        del.textContent = 'احذف المجلد';
        del.addEventListener('click', function () {
          if (del.dataset.armed) return deleteFolder(cur.id);
          del.dataset.armed = '1';
          del.textContent = 'اضغط تاني: الكتب هترجع للمكتبة';
        });
        crumbs.appendChild(ren);
        crumbs.appendChild(del);
      }
    }
    if (tools) tools.hidden = !!openFolder || filtering;
    apply();
  }

  function setHash() {
    try { history.replaceState(null, '', openFolder ? '#folder=' + encodeURIComponent(openFolder) : location.pathname); } catch (_) {}
  }

  if (tools) {
    var newBtn = tools.querySelector('[data-new-folder]');
    if (newBtn) newBtn.addEventListener('click', function () {
      var input = document.createElement('input');
      input.type = 'text';
      input.className = 'folder-input';
      input.placeholder = 'اسم المجلد، وبعدين Enter';
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') createFolder(input.value);
        if (e.key === 'Escape') { input.remove(); newBtn.hidden = false; }
      });
      newBtn.hidden = true;
      newBtn.after(input);
      input.focus();
    });
  }

  /* ---- search, tags, empty state ---- */
  function setTagPanel(open) {
    if (!tagPanel || !tagBtn) return;
    tagPanel.hidden = !open;
    tagBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open && tagSearch) {
      tagSearch.value = '';
      filterTags();
      setTimeout(function () { tagSearch.focus(); }, 0);
    }
  }

  function filterTags() {
    if (!tagSearch) return;
    var q = tagSearch.value.trim().toLowerCase();
    chips.forEach(function (ch) {
      var t = (ch.getAttribute('data-tag') || '').toLowerCase();
      ch.hidden = !!q && t.indexOf(q) === -1;
    });
  }

  function syncTagButton() {
    if (!tagBtn) return;
    tagBtn.classList.toggle('active', !!activeTag);
    if (activeTag) {
      tagBtn.innerHTML = 'tag: <span class="tag-active-name"></span>';
      tagBtn.querySelector('.tag-active-name').textContent = activeTag;
    } else {
      tagBtn.innerHTML = 'الـ tags <span>(' + totalTags + ')</span>';
    }
    if (tagClear) tagClear.hidden = !activeTag;
  }

  function apply() {
    var q = (search && search.value || '').trim().toLowerCase();
    var filtering = !!(activeTag || activeKind || q);
    var shown = 0;
    cards.forEach(function (c) {
      var tags = (c.getAttribute('data-tags') || '').split(' ');
      var kind = c.getAttribute('data-kind') || 'book';
      var okTag = !activeTag || tags.indexOf(activeTag) !== -1;
      var okKind = !activeKind || kind === activeKind;
      var okText = !q || c.textContent.toLowerCase().indexOf(q) !== -1;
      var okFolder = filtering || placeOf(c) === openFolder;
      c.hidden = !(okTag && okKind && okText && okFolder);
      if (!c.hidden) shown += 1;
    });
    kindChips.forEach(function (ch) { ch.classList.toggle('active', (ch.getAttribute('data-kind') || '') === activeKind); });
    chips.forEach(function (ch) { ch.classList.toggle('active', (ch.getAttribute('data-tag') || '') === activeTag); });
    syncTagButton();
    if (empty) {
      empty.hidden = shown !== 0;
      empty.textContent = filtering ? 'مفيش كتاب بالفلتر ده.' : openFolder ? 'المجلد فاضي. اسحب كتاب وحطّه هنا، أو استخدم «نقل».' : (folders().length ? 'كل الكتب جوّه مجلدات.' : 'مفيش كتب لسه.');
    }
  }

  if (shelf) {
    shelf.addEventListener('dragover', function (e) { e.preventDefault(); });
    shelf.addEventListener('drop', function (e) {
      e.preventDefault();
      var pid = e.dataTransfer.getData('text/x-library-item');
      if (pid && e.target === shelf) move(pid, openFolder);
    });
  }

  kindChips.forEach(function (ch) {
    ch.addEventListener('click', function () {
      var k = ch.getAttribute('data-kind') || '';
      activeKind = activeKind === k ? '' : k;
      render();
    });
  });

  if (tagBtn) {
    tagBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      setTagPanel(tagPanel ? tagPanel.hidden : false);
    });
  }
  if (tagClear) {
    tagClear.addEventListener('click', function (e) {
      e.stopPropagation();
      activeTag = '';
      render();
    });
  }
  if (tagSearch) tagSearch.addEventListener('input', filterTags);

  chips.forEach(function (ch) {
    ch.addEventListener('click', function () {
      var t = ch.getAttribute('data-tag') || '';
      activeTag = activeTag === t ? '' : t;
      setTagPanel(false);
      render();
    });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && tagPanel && !tagPanel.hidden) setTagPanel(false);
  });
  if (search) search.addEventListener('input', render);

  /* ---- progress ---- */
  function localState(pid) {
    try { return JSON.parse(localStorage.getItem('emad_web_explainer_' + pid) || '{"completed":{}}'); }
    catch (_) { return { completed: {} }; }
  }

  function paint(c, state) {
    var total = parseInt(c.getAttribute('data-chapters') || '0', 10);
    var done = Object.keys(state.completed || {}).filter(function (k) { return /^ch-\d+$/.test(k) && state.completed[k]; }).length;
    var pct = total ? Math.round(done / total * 100) : 0;
    var fill = c.querySelector('.progress-fill');
    var label = c.querySelector('.book-progress-label');
    if (fill) fill.style.width = pct + '%';
    if (label) label.textContent = done + ' / ' + total;
  }

  cards.forEach(function (c) { paint(c, localState(c.getAttribute('data-pid'))); });
  layout = readLocal();
  var m = /#folder=([^&]+)/.exec(location.hash);
  if (m) openFolder = decodeURIComponent(m[1]);
  render();
  fetch('/api/state')
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (all) {
      if (!all) return;
      cards.forEach(function (c) {
        var pid = c.getAttribute('data-pid');
        if (all[pid]) paint(c, all[pid]);
      });
      if (all[LAYOUT_KEY]) {
        layout = normalize(all[LAYOUT_KEY]);
        try { localStorage.setItem(LOCAL_KEY, JSON.stringify(layout)); } catch (_) {}
        render();
      } else if (layout.folders.length || Object.keys(layout.place).length) {
        save();
      }
    })
    .catch(function () {});
})();
