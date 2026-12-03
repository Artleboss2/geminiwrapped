/* ------------------------------------------------------------------
   app.js — interface du Gemini Wrapped (format story).
   Tout le traitement se fait dans cet onglet : aucun réseau, aucun stockage.
   ------------------------------------------------------------------ */
(function () {
  'use strict';

  const { readZip } = window.GWZip;
  const { parseActivity, buildStats, pickActivity } = window.GWAnalytics;
  const I = window.GWI18n;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const drop = $('#drop');
  const fileInput = $('#file');
  const statusEl = $('#status');
  const landing = $('#landing');
  const story = $('#story');
  const frame = $('#frame');
  const stage = $('#storyStage');
  const progress = $('#storyProgress');

  const state = {
    stats: null,
    slides: [],
    nodes: [],
    segments: [],
    i: 0,
    remaining: 0,
    startedAt: 0,
    timer: 0,
    raf: 0,
    paused: false,
    manualPause: false,
    ended: false,
    langChosen: false,
  };

  let busy = false;

  /* ---------------- traduction statique ---------------- */
  function applyStatic() {
    $$('[data-i18n]').forEach((el) => {
      el.textContent = I.t(el.dataset.i18n);
    });
    $$('.lang__btn').forEach((b) => b.classList.toggle('is-active', b.dataset.lang === I.getLang()));
    $('#prevBtn').setAttribute('aria-label', I.t('story.prev'));
    $('#nextBtn').setAttribute('aria-label', I.t('story.next'));
    updatePauseUI();
    document.title = I.getLang() === 'fr' ? 'Gemini Wrapped — ta rétrospective privée' : 'Gemini Wrapped — your private recap';
  }

  function setStatus(text, isError) {
    statusEl.innerHTML = '';
    statusEl.classList.toggle('is-error', !!isError);
    if (!text) return;
    if (!isError) {
      const s = document.createElement('span');
      s.className = 'spinner';
      statusEl.appendChild(s);
    }
    const span = document.createElement('span');
    span.textContent = text;
    statusEl.appendChild(span);
  }

  /* ---------------- ingestion ---------------- */
  function humanSize(bytes) {
    if (bytes > 1073741824) return (bytes / 1073741824).toFixed(1) + ' Go';
    if (bytes > 1048576) return Math.round(bytes / 1048576) + ' Mo';
    return Math.round(bytes / 1024) + ' Ko';
  }

  async function collectHtml(files) {
    const found = [];
    const list = [...files];
    for (const file of list) {
      if (/\.zip$/i.test(file.name) || file.type === 'application/zip') {
        setStatus(I.t('status.zip', { name: file.name, size: humanSize(file.size) }));
        const buffer = await file.arrayBuffer();
        const entries = await readZip(buffer);
        const htmlEntries = entries.filter((e) => /\.html?$/i.test(e.name) && e.size > 5000);
        setStatus(I.t('status.unzip', { n: htmlEntries.length }));
        for (const entry of htmlEntries) found.push({ name: entry.name, html: await entry.text() });
      } else if (/\.html?$/i.test(file.name)) {
        setStatus(I.t('status.html', { name: file.name }));
        found.push({ name: file.name, html: await file.text() });
      }
    }
    return found;
  }

  async function processFiles(fileList) {
    if (busy) return;
    const files = [...fileList];
    if (!files.length) return;

    busy = true;
    drop.classList.add('is-busy');
    try {
      const htmls = await collectHtml(files);
      if (!htmls.length) throw new Error(I.t('err.noHtml'));

      setStatus(I.t('status.finding'));
      const activity = pickActivity(htmls);
      if (!activity) throw new Error(I.t('err.notActivity'));

      await new Promise((r) => setTimeout(r, 30));
      setStatus(I.t('status.parsing'));
      const rows = parseActivity(activity.html);
      if (!rows.length) throw new Error(I.t('err.noRows'));

      setStatus(I.t('status.computing', { n: I.fmt(rows.length) }));
      await new Promise((r) => setTimeout(r, 20));
      const stats = buildStats(rows);

      if (!state.langChosen) {
        const nav = (navigator.language || 'fr').toLowerCase();
        I.setLang(stats.langHint || (nav.startsWith('fr') ? 'fr' : 'en'));
      }
      applyStatic();
      showStory(stats);
      setStatus('');
    } catch (err) {
      setStatus(err && err.message ? err.message : I.t('err.generic'), true);
      busy = false;
      drop.classList.remove('is-busy');
      return;
    }
    busy = false;
    drop.classList.remove('is-busy');
  }

  /* ---------------- montage des cartes ---------------- */
  function buildStory(targetIndex) {
    const slides = window.GWStory.build(state.stats, I.getLang());
    state.slides = slides;
    stage.innerHTML = slides
      .map((sl) => `<article class="slide" data-theme="${sl.theme}" data-id="${sl.id}">${sl.html}</article>`)
      .join('');
    progress.innerHTML = slides.map(() => '<span class="seg"><i></i></span>').join('');
    state.nodes = [...stage.children];
    state.segments = [...progress.children].map((seg) => seg.firstElementChild);

    const idx = Math.max(0, Math.min(slides.length - 1, targetIndex == null ? state.i : targetIndex));
    state.i = -1;
    goTo(idx);
  }

  function showStory(stats) {
    state.stats = stats;
    landing.hidden = true;
    story.hidden = false;
    document.body.classList.add('is-story');
    window.scrollTo({ top: 0, behavior: 'auto' });
    state.i = 0;
    buildStory(0);
  }

  function hideStory() {
    stopPaint();
    clearTimeout(state.timer);
    story.hidden = true;
    landing.hidden = false;
    document.body.classList.remove('is-story');
    state.slides = [];
    state.nodes = [];
    state.segments = [];
    state.stats = null;
    fileInput.value = '';
    $('#confetti').hidden = true;
    window.scrollTo({ top: 0, behavior: 'auto' });
    setStatus('');
  }

  /* ---------------- moteur ----------------
     L'avance est pilotée par un timer (et non par requestAnimationFrame) :
     l'onglet en arrière-plan continue d'avancer, la peinture reste fluide
     quand il est visible. */
  function schedule(delay) {
    clearTimeout(state.timer);
    state.startedAt = performance.now();
    state.timer = setTimeout(advance, Math.max(0, delay));
  }

  function advance() {
    if (state.paused || state.ended) return;
    if (state.i < state.slides.length - 1) goTo(state.i + 1);
  }

  function startPaint() {
    if (state.raf) return;
    state.raf = requestAnimationFrame(paintLoop);
  }

  function stopPaint() {
    if (state.raf) cancelAnimationFrame(state.raf);
    state.raf = 0;
  }

  function paintLoop() {
    state.raf = 0;
    if (!state.slides.length) return;
    if (!state.ended) {
      const dur = state.slides[state.i].duration || 1;
      const elapsed = dur - state.remaining + (state.paused ? 0 : performance.now() - state.startedAt);
      paint(elapsed / dur);
    }
    state.raf = requestAnimationFrame(paintLoop);
  }

  function paint(p) {
    state.segments.forEach((seg, k) => {
      seg.style.width = k < state.i ? '100%' : k === state.i ? Math.min(100, p * 100).toFixed(2) + '%' : '0%';
    });
  }

  function goTo(i) {
    if (!state.slides.length) return;
    i = Math.max(0, Math.min(state.slides.length - 1, i));
    const last = i === state.slides.length - 1;
    clearTimeout(state.timer);
    state.i = i;
    state.ended = false;
    state.paused = false;
    state.manualPause = false;
    state.remaining = last ? 0 : state.slides[i].duration || 8000;
    updatePauseUI();

    state.nodes.forEach((n, k) => n.classList.toggle('is-active', k === i));
    animateNumbers(state.nodes[i]);

    const hint = $('#storyHint');
    $('#storyCounter').textContent = (i + 1) + ' / ' + state.slides.length;
    hint.textContent = I.t(last ? 'story.notice' : 'story.hint');
    hint.classList.toggle('is-hidden', i > 0 && !last);

    if (last) {
      state.ended = true;
      paint(1);
      burst();
    } else {
      paint(0);
      schedule(state.remaining);
    }
    startPaint();
  }

  const next = () => { if (state.i < state.slides.length - 1) goTo(state.i + 1); };
  const prev = () => { goTo(state.i - 1); };

  function setPaused(v, manual) {
    if (state.ended && v) return;
    if (v && !state.paused) {
      state.remaining = Math.max(0, state.remaining - (performance.now() - state.startedAt));
      clearTimeout(state.timer);
      state.timer = 0;
    } else if (!v && state.paused) {
      schedule(state.remaining || 2000);
    } else if (!v) {
      return;
    }
    state.paused = v;
    if (manual) state.manualPause = v;
    updatePauseUI();
  }

  function updatePauseUI() {
    const btn = $('#pauseBtn');
    if (!btn) return;
    btn.querySelector('.icon-pause').hidden = state.paused;
    btn.querySelector('.icon-play').hidden = !state.paused;
    btn.setAttribute('aria-label', I.t(state.paused ? 'story.play' : 'story.pause'));
  }

  /* ---------------- chiffres animés ---------------- */
  function animateNumbers(scope) {
    if (!scope) return;
    $$('[data-num]:not(.counted)', scope).forEach((el) => {
      const target = parseFloat(el.dataset.num);
      const dec = +(el.dataset.dec || 0);
      if (!Number.isFinite(target)) return;
      el.classList.add('counted');
      const fmtMode = el.dataset.fmt;
      const show = (v) => {
        el.textContent = fmtMode === 'money' ? I.money(v) : dec ? I.fmt1(v) : I.fmt(Math.round(v));
      };
      if (reduced()) { show(target); return; }
      const dur = 1100;
      const t0 = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - t0) / dur);
        const eased = 1 - Math.pow(1 - t, 3);
        show(target * eased);
        if (t < 1) requestAnimationFrame(step);
        else show(target);
      };
      requestAnimationFrame(step);
      // filet de sécurité : si les frames sont suspendues, le chiffre final apparaît quand même
      setTimeout(() => show(target), dur + 200);
    });
  }

  /* ---------------- confettis ---------------- */
  function burst() {
    if (reduced()) return;
    const canvas = $('#confetti');
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = frame.clientWidth;
    const H = frame.clientHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.hidden = false;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const colors = ['#ffd9a8', '#ff7d9c', '#a06bff', '#6ea8ff', '#ffffff'];
    const parts = Array.from({ length: 90 }, () => ({
      x: W * (0.2 + Math.random() * 0.6),
      y: H * (0.5 + Math.random() * 0.2),
      vx: (Math.random() - 0.5) * 7,
      vy: -5 - Math.random() * 7,
      w: 4 + Math.random() * 5,
      h: 6 + Math.random() * 7,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.2,
      color: colors[(Math.random() * colors.length) | 0],
    }));

    const t0 = performance.now();
    const tick = (now) => {
      const t = (now - t0) / 1000;
      ctx.clearRect(0, 0, W, H);
      const life = Math.max(0, 1 - t / 3.2);
      parts.forEach((p) => {
        p.vy += 0.2;
        p.vx *= 0.995;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        ctx.save();
        ctx.globalAlpha = life;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
      if (t < 3.4) requestAnimationFrame(tick);
      else { ctx.clearRect(0, 0, W, H); canvas.hidden = true; }
    };
    requestAnimationFrame(tick);
  }

  /* ---------------- copie du résumé ---------------- */
  async function copySummary(btn) {
    if (!state.stats) return;
    const text = window.GWStory.summaryText(state.stats, I.getLang());
    const done = () => {
      const old = btn.textContent;
      btn.textContent = I.t('finale.copied');
      setTimeout(() => { btn.textContent = old; }, 1700);
    };
    try {
      await navigator.clipboard.writeText(text);
      done();
    } catch (err) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { /* silencieux */ }
      ta.remove();
    }
  }

  /* ---------------- interactions ---------------- */
  $('#prevBtn').addEventListener('click', prev);
  $('#nextBtn').addEventListener('click', next);
  $('#pauseBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    setPaused(!state.paused, true);
  });

  stage.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'copy') copySummary(btn);
    else if (act === 'replay') goTo(0);
    else if (act === 'new') hideStory();
  });

  // tap = suivant, appui long = pause, glissement = navigation
  let press = null;
  frame.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    if (state.ended) return;
    press = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false, held: false };
    press.timer = setTimeout(() => {
      if (press && !press.moved) {
        press.held = true;
        setPaused(true, true);
      }
    }, 240);
  });
  window.addEventListener('pointermove', (e) => {
    if (!press) return;
    if (Math.abs(e.clientX - press.x) > 22 || Math.abs(e.clientY - press.y) > 22) {
      press.moved = true;
      clearTimeout(press.timer);
    }
  });
  window.addEventListener('pointerup', (e) => {
    if (!press) return;
    clearTimeout(press.timer);
    const p = press;
    press = null;
    if (p.held) { setPaused(false, true); return; }
    if (state.ended) return;
    if (p.moved) {
      const dx = e.clientX - p.x;
      if (Math.abs(dx) > 55) { dx < 0 ? next() : prev(); }
      return;
    }
    if (performance.now() - p.t > 500) return;
    const rect = frame.getBoundingClientRect();
    const x = e.clientX - rect.left;
    if (x < rect.width * 0.3) prev();
    else next();
  });
  window.addEventListener('pointercancel', () => { if (press) { clearTimeout(press.timer); press = null; setPaused(false, true); } });

  window.addEventListener('keydown', (e) => {
    if (story.hidden) return;
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); next(); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prev(); }
    else if (e.key.toLowerCase() === 'p') { e.preventDefault(); setPaused(!state.paused, true); }
  });

  document.addEventListener('visibilitychange', () => {
    if (story.hidden) return;
    if (document.hidden) setPaused(true, false);
    else if (!state.manualPause) setPaused(false, false);
  });

  // changement de langue : reconstruit les cartes sur place
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lang]');
    if (!b) return;
    const lang = b.dataset.lang;
    if (lang === I.getLang()) return;
    state.langChosen = true;
    I.setLang(lang);
    applyStatic();
    if (state.stats && !story.hidden) buildStory(state.i);
  });

  // dépôt de fichier
  drop.addEventListener('click', () => fileInput.click());
  drop.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
  });
  fileInput.addEventListener('change', () => {
    if (fileInput.files && fileInput.files.length) processFiles(fileInput.files);
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    window.addEventListener(evt, (e) => {
      if (!e.dataTransfer) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      drop.classList.add('is-drag');
    });
  });
  ['dragleave', 'dragend'].forEach((evt) => {
    window.addEventListener(evt, (e) => {
      if (e.target === drop || e.relatedTarget === null) drop.classList.remove('is-drag');
    });
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('is-drag');
    if (e.dataTransfer && e.dataTransfer.files.length) processFiles(e.dataTransfer.files);
  });

  // révélation de l'accueil
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.classList.add('is-in');
      io.unobserve(en.target);
    });
  }, { threshold: 0.15 });
  $$('[data-reveal]').forEach((el) => io.observe(el));

  applyStatic();
})();
