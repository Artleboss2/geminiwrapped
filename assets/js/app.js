/* ------------------------------------------------------------------
   app.js — interface du Gemini Wrapped.
   Tout le traitement se fait dans cet onglet : aucun réseau, aucun stockage.
   ------------------------------------------------------------------ */
(function () {
  'use strict';

  const { readZip } = window.GWZip;
  const { parseActivity, buildStats, pickActivity } = window.GWAnalytics;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const nf0 = new Intl.NumberFormat('fr-CA', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('fr-CA', { maximumFractionDigits: 1, minimumFractionDigits: 1 });

  const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const WEEKDAYS_SHORT = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];
  const WEEKDAYS_LONG = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

  const longDate = (d) => `${d.getDate()} ${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
  const shortDate = (d) => `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
  const pct = (n) => nf0.format(Math.round(n));

  function excerpt(text, max) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (t.length <= max) return t;
    const cut = t.slice(0, max);
    const at = cut.lastIndexOf(' ');
    return cut.slice(0, at > max * 0.5 ? at : max).trim() + '…';
  }

  /* ---------------- liaison HTML ---------------- */
  function bind(name, value) {
    $$(`[data-bind="${name}"]`).forEach((el) => {
      if (typeof value === 'number' && Number.isFinite(value)) {
        el.dataset.num = String(value);
        el.textContent = nf0.format(Math.round(value));
      } else {
        delete el.dataset.num;
        el.textContent = value;
      }
    });
  }

  function animateNumbers(scope) {
    $$('[data-num]:not(.counted)', scope).forEach((el) => {
      const target = parseFloat(el.dataset.num);
      if (!Number.isFinite(target)) return;
      el.classList.add('counted');
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        el.textContent = fmtNum(target);
        return;
      }
      const dur = 1200;
      const start = performance.now();
      const decimals = Math.abs(target % 1) > 0.001;
      const step = (now) => {
        const t = Math.min(1, (now - start) / dur);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = decimals ? nf1.format(target * eased) : nf0.format(Math.round(target * eased));
        if (t < 1) requestAnimationFrame(step);
        else el.textContent = fmtNum(target);
      };
      requestAnimationFrame(step);
    });
  }

  function fmtNum(n) {
    return Math.abs(n % 1) > 0.001 ? nf1.format(n) : nf0.format(Math.round(n));
  }

  /* ---------------- ingestion ---------------- */
  const drop = $('#drop');
  const fileInput = $('#file');
  const statusEl = $('#status');
  const landing = $('#landing');
  const wrapped = $('#wrapped');
  const rail = $('#rail');

  let busy = false;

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

  function humanSize(bytes) {
    if (bytes > 1024 * 1024 * 1024) return (bytes / 1073741824).toFixed(1) + ' Go';
    if (bytes > 1024 * 1024) return Math.round(bytes / 1048576) + ' Mo';
    return Math.round(bytes / 1024) + ' Ko';
  }

  async function collectHtml(files) {
    const found = [];
    const list = [...files];
    for (let i = 0; i < list.length; i++) {
      const file = list[i];
      if (/\.zip$/i.test(file.name) || file.type === 'application/zip') {
        setStatus(`Lecture de ${file.name} (${humanSize(file.size)})…`);
        const buffer = await file.arrayBuffer();
        const entries = await readZip(buffer, () => {});
        const htmlEntries = entries.filter((e) => /\.html?$/i.test(e.name) && e.size > 5000);
        setStatus(`Décompression de ${htmlEntries.length} fichier(s) HTML…`);
        for (const entry of htmlEntries) {
          found.push({ name: entry.name, html: await entry.text() });
        }
      } else if (/\.html?$/i.test(file.name)) {
        setStatus(`Lecture de ${file.name}…`);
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
      if (!htmls.length) {
        throw new Error("Aucun fichier HTML trouvé. Dépose le .zip Takeout ou le fichier MonActivité.html directement.");
      }

      setStatus('Recherche de ton activité Gemini…');
      const activity = pickActivity(htmls);
      if (!activity) {
        throw new Error("Ce fichier ne ressemble pas à un export d'activité Gemini. Cherche Takeout / Mon activité / applications Gemini / MonActivité.html.");
      }

      await new Promise((r) => setTimeout(r, 40));
      setStatus('Lecture de tes prompts…');
      const rows = parseActivity(activity.html);
      if (!rows.length) throw new Error("Aucune activité lisible dans ce fichier.");

      setStatus(`Calcul de ton année (${nf0.format(rows.length)} événements)…`);
      await new Promise((r) => setTimeout(r, 30));
      const stats = buildStats(rows);

      render(stats);
      setStatus('');
    } catch (err) {
      setStatus(err && err.message ? err.message : 'Une erreur est survenue pendant la lecture du fichier.', true);
      busy = false;
      drop.classList.remove('is-busy');
      return;
    }
    busy = false;
    drop.classList.remove('is-busy');
  }

  /* ---------------- rendu ---------------- */
  let lastStats = null;

  function render(s) {
    lastStats = s;
    const monthName = (m) => MONTHS_LONG[m.month] + ' ' + m.year;

    bind('promptCount', s.promptCount);
    bind('totalEntries', s.totalEntries);
    bind('userWords', s.userWords);
    bind('respWords', s.respWords);
    bind('ratio', s.ratio);
    bind('avgPromptWords', s.avgPromptWords);
    bind('pages', s.pages);
    bind('petitPrince', s.petitPrince);
    bind('conversationCount', s.conversations);
    bind('activeDays', s.activeDays);
    bind('spanDays', s.spanDays);
    bind('perActiveDay', s.perActiveDay);
    bind('streak', s.streak);
    bind('peakHour', s.peakHour + ' h');
    bind('peakHourCount', s.peakHourCount);
    bind('attachFiles', s.attachFiles);
    bind('attachEntries', s.attachEntries);
    bind('canvasCount', s.canvasCount);
    bind('commentCount', s.commentCount);
    bind('signature', s.signature || '—');
    bind('firstDate', longDate(s.first));
    bind('lastDate', longDate(s.last));

    bind('busiestDay', longDate(s.busiestDate));
    bind('busiestDay2', longDate(s.busiestDate));
    bind('busiestDayCount', s.busiestCount);
    bind('busiestDayCount2', s.busiestCount);
    bind('busiestDayDetail', `un ${WEEKDAYS_LONG[(s.busiestDate.getDay() + 6) % 7]}`);
    bind('periodSpan', `${shortDate(s.first)} → ${shortDate(s.last)} · ${nf0.format(s.spanDays)} jours`);

    bind('longestConvCount', s.longestConv.count);
    bind('longestConvTitle', excerpt(s.longestConv.title, 220) || '—');

    bind('longestPromptWords', s.longestPromptWords);
    bind('longestPromptExcerpt', '« ' + excerpt(s.longestPrompt.text, 230) + ' »');
    bind('longestPromptDate', shortDate(s.longestPrompt.date));
    bind('longestRespWords', s.longestRespWords);
    bind('longestRespExcerpt', excerpt(s.longestResp.body, 230));
    bind('longestRespDate', shortDate(s.longestResp.date));

    // notes éditoriales
    const coverage = Math.round((s.activeDays / s.spanDays) * 100);
    bind('coverageNote', `${nf0.format(s.totalEntries)} événements dans ton export, dont ${nf0.format(s.promptCount)} prompts. Tu as parlé à Gemini ${coverage} % des jours de la période.`);

    const daypart = s.peakHour < 5 ? 'nocturne' : s.peakHour < 11 ? 'matinal' : s.peakHour < 17 ? 'diurne' : s.peakHour < 22 ? 'du soir' : 'nocturne';
    bind('chronoNote', `Ton heure de pointe : ${s.peakHour} h, avec ${nf0.format(s.peakHourCount)} prompts. Ton rythme est plutôt ${daypart}.`);

    const prefDay = s.weekdayHist.indexOf(Math.max(...s.weekdayHist));
    const prefDayPct = Math.round((s.weekdayHist[prefDay] / s.promptCount) * 100);
    bind('nightNote', `Ton jour préféré : le ${WEEKDAYS_LONG[prefDay]}, avec ${nf0.format(s.weekdayHist[prefDay])} prompts (${prefDayPct} %). Entre minuit et 6 h, tu n'as écrit que ${pct(s.nightPct)} % de tes prompts.`);

    const calmMonth = s.months.reduce((a, b) => (b.count < a.count ? b : a), s.months[0]);
    bind('topMonthHeadline', `${monthName(s.topMonth).replace(/^./, (c) => c.toUpperCase())} : ton mois record.`);
    bind('topMonthNote', `${nf0.format(s.topMonth.count)} prompts ce mois-là. À l'inverse, ${monthName(calmMonth)} a été le plus calme avec ${nf0.format(calmMonth.count)} prompts.`);

    // portrait
    const ARCH = {
      night: {
        title: 'Le Veilleur Nocturne',
        desc: "Tu écris quand la ville dort. Une bonne part de tes prompts arrive entre minuit et l'aube — les meilleures idées ne respectent pas les horaires de bureau.",
      },
      archive: {
        title: "L'Archiviste",
        desc: "Tu ne décris pas, tu fournis le dossier. Une bonne partie de tes prompts arrive avec un fichier joint : Gemini n'a pas eu à deviner.",
      },
      writer: {
        title: 'Le Romancier de Prompt',
        desc: 'Tes prompts sont des briefs. Contexte, contraintes, ton, format : tu écris pour être compris du premier coup.',
      },
      marathon: {
        title: 'Le Marathonien',
        desc: "Tu ne poses pas une question, tu enchaînes. Gemini est devenu un réflexe quotidien plutôt qu'un outil qu'on ouvre une fois par mois.",
      },
      loyal: {
        title: 'Le Fidèle',
        desc: "Peu de discussions, mais très longues. Tu ouvres un fil et tu le tiens jusqu'au bout plutôt que de repartir de zéro.",
      },
      explorer: {
        title: "L'Explorateur",
        desc: "Un fil par curiosité, un détour, puis un autre sujet. Ton année ressemble à un cabinet de curiosités.",
      },
    };
    const arch = ARCH[s.archetype] || ARCH.explorer;
    bind('archetypeTitle', arch.title);
    bind('archetypeDesc', arch.desc);

    const traits = [
      `<b>${daypart.charAt(0).toUpperCase() + daypart.slice(1)}</b> · pic à ${s.peakHour} h`,
      `<b>${nf1.format(s.perActiveDay)} prompts</b> par jour actif`,
      `<b>${nf0.format(s.streak)} jours</b> d'affilée au maximum`,
    ];
    if (s.attachFiles > 0) traits.push(`<b>${nf0.format(s.attachFiles)} fichiers</b> joints`);
    const traitsEl = $('#traits');
    traitsEl.innerHTML = traits.map((t) => `<span class="trait">${t}</span>`).join('');

    const reasons = [
      `Tu as écrit <b>${nf0.format(s.promptCount)} prompts</b> sur <b>${nf0.format(s.activeDays)} jours</b> — environ un jour sur ${nf1.format(s.spanDays / s.activeDays)} de la période.`,
      `Ton heure de pointe est <b>${s.peakHour} h</b> (${nf0.format(s.peakHourCount)} prompts). Entre minuit et 6 h : <b>${pct(s.nightPct)} %</b> seulement.`,
      `Tes discussions font <b>${nf1.format(s.promptsPerConv)} prompts</b> en moyenne, la plus longue en compte <b>${nf0.format(s.longestConv.count)}</b>.`,
    ];
    if (s.attachEntries > 0) {
      reasons.push(`<b>${nf0.format(s.attachEntries)}</b> de tes prompts arrivaient avec une pièce jointe (${pct((s.attachEntries / s.promptCount) * 100)} %).`);
    }
    $('#reasons').innerHTML = reasons.map((r) => `<li>${r}</li>`).join('');

    // graphiques
    buildHourChart(s);
    buildWeekChart(s);
    buildMonthChart(s);
    buildHeatmap(s);
    buildCloud(s);
    buildTopConvs(s);

    // barres de comparaison
    $$('[data-width]').forEach((el) => {
      if (el.dataset.width === 'you') el.dataset.w = '100';
      else el.dataset.w = String(Math.max(2, Math.min(100, (s.userWords / Math.max(1, s.respWords)) * 100)));
    });

    // affichage
    wrapped.hidden = false;
    rail.hidden = false;
    buildRail();
    landing.hidden = true;
    document.body.classList.remove('is-locked');
    window.scrollTo({ top: 0, behavior: 'auto' });
    observeAll();
  }

  function buildHourChart(s) {
    const max = Math.max(1, ...s.hourHist);
    const chart = $('#hourChart');
    chart.innerHTML = s.hourHist
      .map((c, h) => {
        const hgt = Math.max(2, (c / max) * 100);
        const cls = h === s.peakHour ? 'hbar hbar--peak' : c === 0 ? 'hbar hbar--zero' : 'hbar';
        return `<div class="${cls}" title="${h} h · ${nf0.format(c)} prompt${c > 1 ? 's' : ''}">
          ${h === s.peakHour ? `<span class="hbar__t">${h} h</span>` : ''}
          <span class="hbar__f" style="height:${hgt}%"></span>
        </div>`;
      })
      .join('');
    const old = chart.nextElementSibling;
    if (old && old.classList.contains('hourlabels')) old.remove();
    const labels = document.createElement('div');
    labels.className = 'hourlabels';
    labels.innerHTML = s.hourHist.map((c, h) => `<span>${h % 3 === 0 ? h + 'h' : ''}</span>`).join('');
    chart.insertAdjacentElement('afterend', labels);
  }

  function buildWeekChart(s) {
    const max = Math.max(1, ...s.weekdayHist);
    const peak = s.weekdayHist.indexOf(max);
    $('#weekChart').innerHTML = s.weekdayHist
      .map((c, i) => `<div class="wbar${i === peak ? ' wbar--peak' : ''}" title="${WEEKDAYS_LONG[i]} · ${nf0.format(c)} prompts">
        <span class="wbar__f" style="height:${Math.max(2, (c / max) * 100)}%"></span>
        <span class="wbar__l">${WEEKDAYS_SHORT[i]}</span>
      </div>`)
      .join('');
  }

  function buildMonthChart(s) {
    const max = Math.max(1, ...s.months.map((m) => m.count));
    $('#monthChart').innerHTML = s.months
      .map((m) => {
        const peak = m.year === s.topMonth.year && m.month === s.topMonth.month;
        const label = MONTHS_SHORT[m.month] + (m.month === 0 || m === s.months[0] ? ` ${String(m.year).slice(2)}` : '');
        return `<div class="mbar${peak ? ' mbar--peak' : ''}" title="${MONTHS_LONG[m.month]} ${m.year} · ${nf0.format(m.count)} prompts">
          ${peak ? `<span class="mbar__v">${nf0.format(m.count)}</span>` : ''}
          <span class="mbar__f" style="height:${Math.max(2, (m.count / max) * 100)}%"></span>
          <span class="mbar__l">${label}</span>
        </div>`;
      })
      .join('');
  }

  function buildHeatmap(s) {
    const start = new Date(s.first.getFullYear(), s.first.getMonth(), s.first.getDate());
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const end = new Date(s.last.getFullYear(), s.last.getMonth(), s.last.getDate());
    const cells = [];
    const level = (c) => (c === 0 ? 0 : c <= 2 ? 1 : c <= 5 ? 2 : c <= 9 ? 3 : 4);
    const cursor = new Date(start);
    while (cursor <= end) {
      const week = [];
      for (let d = 0; d < 7; d++) {
        const day = new Date(cursor);
        day.setDate(cursor.getDate() + d);
        if (day > end) { week.push('<span class="hcell" style="visibility:hidden"></span>'); continue; }
        const key = day.getFullYear() + '-' + String(day.getMonth() + 1).padStart(2, '0') + '-' + String(day.getDate()).padStart(2, '0');
        const count = s.dayCounts.get(key) || 0;
        week.push(`<span class="hcell l${level(count)}" title="${shortDate(day)} · ${count ? nf0.format(count) + ' prompts' : 'aucune activité'}"></span>`);
      }
      cells.push(week.join(''));
      cursor.setDate(cursor.getDate() + 7);
    }
    $('#heatmap').innerHTML = cells.join('');
  }

  function buildCloud(s) {
    const el = $('#cloud');
    if (!s.topWords.length) {
      el.innerHTML = '<span class="cw cw--3" style="font-size:1rem">Pas assez de répétitions pour dessiner un nuage.</span>';
      return;
    }
    const max = s.topWords[0].count;
    const min = s.topWords[s.topWords.length - 1].count;
    el.innerHTML = s.topWords
      .map((w, i) => {
        const t = max === min ? 0.6 : (w.count - min) / (max - min);
        const size = 0.85 + t * 2.35;
        const tone = i < 4 ? 1 : i < 10 ? 2 : i < 18 ? 3 : 4;
        return `<span class="cw cw--${tone}" style="font-size:${size.toFixed(2)}rem;transition-delay:${(i * 0.035).toFixed(2)}s" title="${nf0.format(w.count)} occurrences">${w.word}</span>`;
      })
      .join('');
  }

  function buildTopConvs(s) {
    const el = $('#topConvs');
    if (!s.topConvs.length) {
      el.innerHTML = '<p class="hint" style="margin:0">Aucune discussion identifiable dans cet export.</p>';
      return;
    }
    const max = Math.max(1, s.topConvs[0].count);
    el.innerHTML = s.topConvs
      .map((c) => `<div class="tc">
        <span class="tc__l" title="${excerpt(c.title, 400).replace(/"/g, '&quot;')}">${excerpt(c.title, 90)}</span>
        <span class="tc__n">${nf0.format(c.count)} prompts</span>
        <span class="tc__track"><span class="tc__f" data-w="${Math.max(3, (c.count / max) * 100)}"></span></span>
      </div>`)
      .join('');
  }

  /* ---------------- rail & progression ---------------- */
  let chapters = [];

  function buildRail() {
    chapters = $$('#wrapped .chapter');
    rail.innerHTML = chapters
      .map((c, i) => `<button class="rail__dot" type="button" data-i="${i}" aria-label="${c.dataset.label}"><span>${c.dataset.label}</span></button>`)
      .join('');
    $$('.rail__dot', rail).forEach((btn) => {
      btn.addEventListener('click', () => chapters[+btn.dataset.i].scrollIntoView({ behavior: 'smooth', block: 'start' }));
    });
    fillBars();
  }

  function fillBars() {
    $$('[data-w]').forEach((el) => {
      requestAnimationFrame(() => requestAnimationFrame(() => { el.style.width = el.dataset.w + '%'; }));
    });
  }

  function activeRail() {
    const mid = window.innerHeight * 0.45;
    let active = 0;
    chapters.forEach((c, i) => {
      const r = c.getBoundingClientRect();
      if (r.top <= mid) active = i;
    });
    $$('.rail__dot', rail).forEach((d, i) => d.classList.toggle('is-active', i === active));
  }

  let raf = 0;
  function onScroll() {
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const p = max > 0 ? (window.scrollY / max) * 100 : 0;
    doc.style.setProperty('--p', Math.min(100, Math.max(0, p)).toFixed(2) + '%');
    if (wrapped.hidden) return;
    if (raf) return;
    raf = requestAnimationFrame(() => { activeRail(); raf = 0; });
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);

  /* ---------------- révélation ---------------- */
  let observer = null;
  let confettiDone = false;

  function observeAll() {
    if (!observer) {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((e) => {
            if (!e.isIntersecting) return;
            e.target.classList.add('is-in');
            animateNumbers(e.target);
            fillBars();
            if (e.target.classList.contains('chapter--final') && !confettiDone) {
              confettiDone = true;
              burst();
            }
            observer.unobserve(e.target);
          });
        },
        { threshold: 0.15, rootMargin: '0px 0px -6% 0px' }
      );
    }
    $$('[data-reveal], .chartblock, .chapter--final').forEach((el) => observer.observe(el));
    onScroll();
    activeRail();
  }

  /* ---------------- confetti ---------------- */
  function burst() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = $('#confetti');
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth;
    const H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.hidden = false;
    ctx.scale(dpr, dpr);

    const colors = ['#6ea8ff', '#a06bff', '#ff7d9c', '#ffcb7a', '#ffffff'];
    const parts = Array.from({ length: 130 }, () => ({
      x: W / 2 + (Math.random() - 0.5) * W * 0.55,
      y: H * (0.42 + Math.random() * 0.12),
      vx: (Math.random() - 0.5) * 9,
      vy: -6 - Math.random() * 9,
      w: 4 + Math.random() * 6,
      h: 7 + Math.random() * 9,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.22,
      color: colors[(Math.random() * colors.length) | 0],
      life: 1,
    }));

    const t0 = performance.now();
    function frame(now) {
      const t = (now - t0) / 1000;
      ctx.clearRect(0, 0, W, H);
      parts.forEach((p) => {
        p.vy += 0.22;
        p.vx *= 0.995;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        p.life = Math.max(0, 1 - t / 3.4);
        ctx.save();
        ctx.globalAlpha = p.life;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
      if (t < 3.6) requestAnimationFrame(frame);
      else {
        ctx.clearRect(0, 0, W, H);
        canvas.hidden = true;
      }
    }
    requestAnimationFrame(frame);
  }

  /* ---------------- résumé & redémarrage ---------------- */
  function summaryText(s) {
    return [
      'Gemini Wrapped',
      `${nf0.format(s.promptCount)} prompts · ${nf0.format(s.userWords)} mots écrits`,
      `${nf0.format(s.conversations)} discussions · ${nf0.format(s.activeDays)} jours actifs`,
      `Heure de pointe : ${s.peakHour} h`,
      `Mot signature : ${s.signature}`,
      `Profil : ${$('[data-bind="archetypeTitle"]').textContent}`,
      `${shortDate(s.first)} → ${shortDate(s.last)}`,
    ].join('\n');
  }

  $('#copyBtn').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const text = summaryText(lastStats);
    const done = () => {
      const old = btn.textContent;
      btn.textContent = 'Copié ✓';
      setTimeout(() => { btn.textContent = old; }, 1800);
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
      try { document.execCommand('copy'); done(); } catch (e2) { /* silencieux */ }
      ta.remove();
    }
  });

  $('#restartBtn').addEventListener('click', () => {
    wrapped.hidden = true;
    rail.hidden = true;
    landing.hidden = false;
    fileInput.value = '';
    confettiDone = false;
    $('#confetti').hidden = true;
    window.scrollTo({ top: 0, behavior: 'auto' });
    setStatus('');
  });

  /* ---------------- événements de dépôt ---------------- */
  drop.addEventListener('click', () => fileInput.click());
  drop.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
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

  // navigation clavier entre chapitres
  window.addEventListener('keydown', (e) => {
    if (wrapped.hidden) return;
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const mid = window.innerHeight * 0.5;
    let cur = 0;
    chapters.forEach((c, i) => { if (c.getBoundingClientRect().top <= mid) cur = i; });
    const next = e.key === 'ArrowDown' ? Math.min(chapters.length - 1, cur + 1) : Math.max(0, cur - 1);
    chapters[next].scrollIntoView({ behavior: 'smooth', block: 'start' });
    e.preventDefault();
  });

  observeAll();
})();
