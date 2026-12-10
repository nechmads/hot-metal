  /* ---------- the box: every way in opens the sign-up sheet ---------- */
  var su = $('#signup'), suIdea = $('#suIdea'), suIdeaBox = $('#su-d'), suGo = $('#suGo'), suBack = null;
  function openSignup(text, from) {
    suBack = from;
    // With nothing typed the sheet simply invites you in; with an idea it quotes it back.
    suIdeaBox.hidden = !text;
    suIdea.textContent = text ? '“' + text + '”' : '';
    if (text) su.setAttribute('aria-describedby', 'su-d'); else su.removeAttribute('aria-describedby');
    if (typeof su.showModal === 'function') su.showModal(); else su.setAttribute('open', '');
    suGo.focus();
  }
  function closeSignup() { if (typeof su.close === 'function') su.close(); else { su.removeAttribute('open'); onClose(); } }
  function onClose() { if (suBack) suBack.focus({ preventScroll: true }); }
  su.addEventListener('close', onClose);
  $('#suClose').addEventListener('click', closeSignup);
  // A click on the dimmed page (outside the card) closes it.
  su.addEventListener('click', function (e) {
    if (e.target !== su) return;
    var r = su.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeSignup();
  });
  // Keep Tab inside the sheet (the native modal already makes the page behind it inert).
  su.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab') return;
    var f = $$('a[href],button:not([disabled])', su), a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  });
  // The prototype has no account flow: keep the sheet open rather than jump to the top of the page.
  suGo.addEventListener('click', function (e) { e.preventDefault(); });

  function wire(form, field, talk) {
    var go = function () {
      openSignup(field.value.trim(), field);
    };
    form.addEventListener('submit', function (e) { e.preventDefault(); go(); });
    field.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); go(); } });
    talk.addEventListener('click', go);
  }
  var idea = $('#idea'), idea2 = $('#idea2');
  wire($('#box'), idea, $('#talkBtn'));
  wire($('#endbox'), idea2, $('#talkBtn2'));

  /* ---------- how a story comes together: index + one frame, plays by itself in view ---------- */
  var how = $('#how'), tabs = $$('.tab', how), panels = $$('.hp', how), cur = 0, playT = 0, userHow = false, howSeen = false, howHover = false;
  // The draft streams in word by word. The words still to come sit in place, invisible,
  // so the frame never changes height while it types.
  var drafts = $$('.dr-p', how).map(function (p) { return { p: p, t: p.textContent }; }), draftTok = 0;
  function resetDraft() { draftTok++; drafts.forEach(function (d) { d.p.textContent = d.t; }); }
  function streamDraft() {
    var my = ++draftTok, caret = el('span', 'caret'), pi = 0, k = 0;
    var parts = drafts.filter(function (d) { return d.p.offsetParent; }).map(function (d) {
      var shown = document.createTextNode(''), rest = el('span', 'ghost', d.t);
      d.p.textContent = ''; d.p.appendChild(shown); d.p.appendChild(rest);
      return { p: d.p, shown: shown, rest: rest, words: d.t.split(' ') };
    });
    (function tick() {
      if (my !== draftTok) return;
      var q = parts[pi]; k++;
      q.shown.data = q.words.slice(0, k).join(' ');
      q.rest.textContent = k < q.words.length ? ' ' + q.words.slice(k).join(' ') : '';
      q.p.insertBefore(caret, q.rest);
      if (k >= q.words.length) {
        pi++; k = 0;
        if (pi >= parts.length) { setTimeout(function () { if (my === draftTok) caret.remove(); }, 900); return; }
      }
      setTimeout(tick, 55);
    })();
  }
  function showStep(i, focus) {
    cur = i;
    tabs.forEach(function (t, k) { t.setAttribute('aria-selected', String(k === i)); t.tabIndex = k === i ? 0 : -1; });
    panels.forEach(function (p, k) { p.classList.toggle('on', k === i); });
    if (i === 3 && !RM.matches && !tall()) streamDraft(); else resetDraft();
    if (focus) tabs[i].focus();
  }
  function play() {
    clearInterval(playT);
    if (userHow || !howSeen || howHover || RM.matches || tall()) return;
    playT = setInterval(function () { showStep((cur + 1) % tabs.length); }, 4300);
  }
  if (!RM.matches) {
    how.classList.add('is-live');
    $('#howTabs').setAttribute('role', 'tablist');
    $('#howTabs').setAttribute('aria-orientation', 'vertical');
    tabs.forEach(function (t, i) {
      t.setAttribute('role', 'tab');
      panels[i].setAttribute('role', 'tabpanel');
      panels[i].setAttribute('aria-labelledby', t.id);
      t.addEventListener('click', function () { userHow = true; clearInterval(playT); showStep(i); });
      t.addEventListener('keydown', function (e) {
        var n = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key], to = null;
        if (n) to = (i + n + tabs.length) % tabs.length;
        if (e.key === 'Home') to = 0;
        if (e.key === 'End') to = tabs.length - 1;
        if (to === null) return;
        e.preventDefault(); userHow = true; clearInterval(playT); showStep(to, true);
      });
    });
    showStep(0);
    var howIn = $('.how-in', how);
    howIn.addEventListener('mouseenter', function () { howHover = true; clearInterval(playT); });
    howIn.addEventListener('mouseleave', function () { howHover = false; play(); });
    howIn.addEventListener('focusin', function () { howHover = true; clearInterval(playT); });
    howIn.addEventListener('focusout', function (e) { if (!howIn.contains(e.relatedTarget)) { howHover = false; play(); } });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        es.forEach(function (e) { howSeen = e.isIntersecting; if (howSeen) play(); else clearInterval(playT); });
      }, { threshold: 0.45 }).observe(howIn);
    }
  }

  /* ---------- consistency: modes and schedules change the week ---------- */
  var STATUS = {
    ideas: [['New idea', 'idea'], ['New idea', 'idea'], ['Scouting', 'sc']],
    review: [['Ready for review', 'rev'], ['Ready for review', 'rev'], ['Drafting', 'sc']],
    publish: [['Published', 'pub'], ['Published', 'pub'], ['Drafting', 'sc']]
  };
  var SCHED = {
    several: { days: [3, 3, 3, 3, 3, 3, 3], when: ['9 am', '1 pm', '5 pm'] },
    daily: { days: [1, 1, 1, 1, 1, 1, 1], when: ['Mon', 'Tue', 'Wed'] },
    few: { days: [1, 0, 0, 1, 0, 0, 1], when: ['Mon', 'Thu', 'Sun'] },
    weekly: { days: [1, 0, 0, 0, 0, 0, 0], when: ['Last Mon', 'This Mon', 'Next Mon'] }
  };
  var consRows = $('#consRows'), weekDays = $$('#week span');
  function val(name) { var c = $('input[name=' + name + ']:checked'); return c ? c.value : null; }
  function renderCons() {
    var m = STATUS[val('mode')], s = SCHED[val('sched')];
    weekDays.forEach(function (d, i) {
      var em = $('em', d); em.textContent = '';
      for (var k = 0; k < s.days[i]; k++) em.appendChild(el('i'));
    });
    $$('li', consRows).forEach(function (li, i) {
      $('.d', li).textContent = s.when[i];
      var b = $('.badge', li); b.className = 'badge ' + m[i][1]; b.textContent = '';
      if (m[i][1] === 'sc') { var sp = el('span', 'spin'); sp.setAttribute('aria-hidden', 'true'); b.appendChild(sp); }
      if (m[i][1] === 'pub') b.appendChild(svg(CHECK));
      b.appendChild(document.createTextNode(m[i][0]));
    });
    consRows.classList.remove('flash'); void consRows.offsetWidth; consRows.classList.add('flash');
  }
  $$('#cons input').forEach(function (r) { r.addEventListener('change', renderCons); });

  /* ---------- moments: each one wakes up (animations, loops) when it scrolls into view ---------- */
  var scenes = $$('.scene');
  function sceneOn(sc, on) {
    if (sc.classList.contains('on') === on) return;
    sc.classList.toggle('on', on);
    if (sc.classList.contains('sc-talk')) talkLoop(on);
    if (sc.classList.contains('sc-looks')) lookLoop(on);
  }
  function startScenes() {
    if (tall()) {
      // Full-page captures and giant windows: every moment in its finished state.
      document.documentElement.classList.add('still');
      reveals.forEach(function (n) { n.classList.add('in'); });
      scenes.forEach(function (sc) { sceneOn(sc, true); });
      return;
    }
    if (!io) { scenes.forEach(function (sc) { sceneOn(sc, true); }); return; }
    var sio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { sceneOn(e.target, e.isIntersecting); });
    }, { threshold: 0.3 });
    scenes.forEach(function (sc) { sio.observe(sc); });
  }

  /* Talk: a ticking timer and the call moving from "before" to "after" a draft */
  var call = $('#call'), timer = $('#timer'), secs = 221, tickT = 0, phaseT = 0;
  function talkLoop(on) {
    clearInterval(tickT); clearInterval(phaseT); call.classList.remove('pb');
    if (!on) return;
    tickT = setInterval(function () { secs++; timer.textContent = String(Math.floor(secs / 60)).padStart(2, '0') + ':' + String(secs % 60).padStart(2, '0'); }, 1000);
    if (!RM.matches) phaseT = setInterval(function () { call.classList.toggle('pb'); }, 7000);
  }

  /* Looks: one readable slice at a time; the names pick one, and it slowly cycles on its own */
  var cards = $$('.lk'), names = $$('#names button'), namesBar = $('#names');
  var looks = $('.sc-looks'), lookT = 0, lookK = 3, userLook = false;
  function showLook(k) {
    lookK = +k;
    cards.forEach(function (c) { c.classList.toggle('on', +c.dataset.k === lookK); });
    names.forEach(function (b) {
      var on = +b.dataset.k === lookK; b.setAttribute('aria-pressed', String(on));
      if (on && namesBar.scrollWidth > namesBar.clientWidth + 2) {
        var br = b.getBoundingClientRect(), nr = namesBar.getBoundingClientRect();
        namesBar.scrollTo({ left: namesBar.scrollLeft + br.left - nr.left - nr.width / 2 + br.width / 2, behavior: RM.matches ? 'auto' : 'smooth' });
      }
    });
  }
  function lookLoop(on) {
    clearInterval(lookT);
    if (!on || RM.matches || tall()) return;
    lookT = setInterval(function () { if (!userLook) showLook((lookK + 1) % 8); }, 3200);
  }
  names.forEach(function (b) {
    b.addEventListener('click', function () { userLook = true; showLook(b.dataset.k); });
    b.addEventListener('focus', function () { showLook(b.dataset.k); });
    b.addEventListener('mouseenter', function () { showLook(b.dataset.k); });
  });
  looks.addEventListener('mouseenter', function () { userLook = true; });
  looks.addEventListener('mouseleave', function () { userLook = false; });
  looks.addEventListener('focusin', function () { userLook = true; });
  looks.addEventListener('focusout', function (e) { if (!looks.contains(e.relatedTarget)) userLook = false; });
  // On narrow screens the names strip scrolls: start at its first look ("Starter").
  if (namesBar.scrollWidth > namesBar.clientWidth + 2) { showLook(0); namesBar.scrollLeft = 0; }

  startScenes();

  /* #signup opens the sheet with the first idea (for sharing and screenshots) */
  if (location.hash === '#signup') { idea.value = FIRST; openSignup(FIRST, idea); }
