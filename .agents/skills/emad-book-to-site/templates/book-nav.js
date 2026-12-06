/* emad-book-to-site: contents drawer on small screens, scroll-spy for the section list, sidebar filter. */
(function () {
  'use strict';
  var body = document.body;
  var bar = document.querySelector('.top-navbar');
  var side = document.querySelector('.sidebar');

  if (bar && side) {
    var toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'nav-toggle';
    toggle.textContent = 'المحتويات';
    bar.insertBefore(toggle, bar.querySelector('.progress-container'));
    toggle.addEventListener('click', function () { body.classList.toggle('nav-open'); });
    side.addEventListener('click', function (e) { if (e.target.closest('a')) body.classList.remove('nav-open'); });
  }

  var links = [].slice.call(document.querySelectorAll('.nav-item[href^="#"]'));
  var byId = {};
  links.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });

  function activate(id) {
    links.forEach(function (a) { a.classList.remove('active'); });
    var a = byId[id];
    if (!a) return;
    a.classList.add('active');
    if (side) {
      var top = a.offsetTop;
      if (top < side.scrollTop + 60 || top > side.scrollTop + side.clientHeight - 90) side.scrollTop = Math.max(top - 90, 0);
    }
  }

  if ('IntersectionObserver' in window && !body.classList.contains('book-paged')) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) activate(en.target.id); });
    }, { rootMargin: '-15% 0px -75% 0px' });
    [].forEach.call(document.querySelectorAll('.book-section'), function (s) { io.observe(s); });
  }
  if (links.length && !body.classList.contains('book-paged')) activate(links[0].getAttribute('href').slice(1));

  var search = document.querySelector('.sidebar-search');
  if (search) {
    search.addEventListener('input', function () {
      var q = search.value.trim().toLowerCase();
      [].forEach.call(document.querySelectorAll('.nav-list > li'), function (li) {
        li.style.display = !q || li.textContent.toLowerCase().indexOf(q) !== -1 ? '' : 'none';
      });
    });
  }
})();
