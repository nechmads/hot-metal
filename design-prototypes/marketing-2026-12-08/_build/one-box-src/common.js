  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var RM = window.matchMedia('(prefers-reduced-motion: reduce)');
  // A full-page capture (or an absurdly tall window) gets the calm, finished layout.
  var tall = function () { return window.innerHeight > 1500; };
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function svg(path, cls) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('class', cls || 'i s'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = path; return s;
  }
  var CHECK = '<path d="M5 12.5 9.5 17 19 7.5"/>';

  /* ---------- nav ---------- */
  var top = $('#top');
  var onScroll = function () { top.classList.toggle('scrolled', window.scrollY > 8); };
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  var menu = $('.menu'), sheet = $('#sheet');
  var closeMenu = function () { menu.setAttribute('aria-expanded', 'false'); sheet.hidden = true; };
  menu.addEventListener('click', function () {
    var open = menu.getAttribute('aria-expanded') !== 'true';
    menu.setAttribute('aria-expanded', String(open)); sheet.hidden = !open;
  });
  sheet.addEventListener('click', function (e) { if (e.target.closest('a')) closeMenu(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheet.hidden) { closeMenu(); menu.focus(); } });

  // In-page links glide (programmatic scrolls stay instant).
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]'); if (!a || a.getAttribute('href').length < 2) return;
    var t = document.getElementById(a.getAttribute('href').slice(1)); if (!t) return;
    e.preventDefault(); t.scrollIntoView({ behavior: RM.matches ? 'auto' : 'smooth', block: 'start' });
    history.replaceState(null, '', a.getAttribute('href'));
  });

  /* ---------- reveal on scroll (enhancement; never hides content without JS) ---------- */
  var io = 'IntersectionObserver' in window;
  var reveals = $$('.rv');
  if (!io || tall()) { reveals.forEach(function (n) { n.classList.add('in'); }); }
  else {
    var rvo = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); rvo.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach(function (n) { rvo.observe(n); });
  }
