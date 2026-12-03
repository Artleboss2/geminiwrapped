/* ------------------------------------------------------------------
   analytics.js — lecture de l'export Gemini (MonActivité.html) et calcul
   de toutes les statistiques du wrapped. Aucune requête réseau.
   ------------------------------------------------------------------ */
(function () {
  'use strict';

  const MONTHS = {
    janv: 0, janvier: 0, jan: 0,
    févr: 1, fevr: 1, février: 1, fevrier: 1, fév: 1, fev: 1, feb: 1,
    mars: 2, mar: 2,
    avr: 3, avril: 3, apr: 3,
    mai: 4, may: 4,
    juin: 5, jun: 5,
    juil: 6, juillet: 6, jul: 6,
    août: 7, aout: 7, aug: 7,
    sept: 8, sep: 8, septembre: 8,
    oct: 9, octobre: 9,
    nov: 10, novembre: 10,
    déc: 11, dec: 11, décembre: 11, decembre: 11,
  };

  const DATE_FR = /(\d{1,2})\s+([\p{L}]{3,10})\.?\s+(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/u;
  const DATE_EN = /([A-Z][a-z]{2,9})\s+(\d{1,2}),\s*(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([AP]M))?/i;

  const STOP = new Set((
    'au aux avec ce ces cet cette dans de des du elle en et eux il ils je la le les leur lui ma mais me meme mes moi mon ne nos notre nous on ou par pas pour qu que qui sa se ses son sur ta te tes toi ton tu un une vos votre vous c d j l m n s t y a ai as au avez avons ont avait etaient etait ete etre est sont soit ete ' +
    'donc or ni car si plus moins tres trop tout tous toute toutes comme aussi alors quand comment pourquoi quel quelle quels quelles jusqu afin ainsi encore deja toujours jamais bien fait faire fais faisait peux peut pouvoir veux veut vouloir dois doit dire dit sais savoir vois voir donner donne utilise utiliser utilisant usage ca cela ceci deux trois quatre cinq oui non ok bon voila ici alors apres avant pendant depuis entre vers chez sans sous autre autres beaucoup peu fait ' +
    'stp svp merci please aide aider peux-tu veuillez exemple exemples explication explications expliquer detail details detailles ' +
    'fichier fichiers joint joints jointe jointes cm ci ' +
    'the and of to in is are was were for on at by with from as an this that these those it be been have has had do does did not no but or if then than so such can will would should could may might i you he she we they them my your his her our their what which who whom how why when where about into over under more most other some any all each few both just very also ' +
    'gemini google http https www com html htm css js json png jpg jpeg gif svg pdf docx xlsx mp4 mov wav txt csv url api div span class src href img script style body head const let var function return console log error token name true false null undefined async await chalk taobao network data ' +
    'publickey import export def numpy pandas matplotlib print width height color font margin padding border background display flex grid none auto block inline px rem em rgba rgb ' +
    'juste vraiment genre truc chose choses machin plein ok ouais'
  ).split(/\s+/).filter(Boolean));

  // apostrophes et traits d'union restent dans le mot : « j'ai » = 1 mot
  const WORD_RE = /[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu;

  function words(text) {
    const m = String(text || '').toLowerCase().match(WORD_RE);
    return m || [];
  }

  /**
   * Estimation du nombre de tokens. Un token vaut ~4,3 caractères en français
   * (mesures sur tokenizers récents : 4,5 à 4,7 pour l'anglais, ~1,2 à 1,4×
   * plus de tokens par caractère en français). On garde aussi un plancher par
   * mot (1,35 token/mot) pour ne pas sous-estimer les textes très ponctués.
   */
  function estimateTokens(text) {
    const s = String(text || '');
    if (!s) return 0;
    const wordCount = (s.match(/\S+/g) || []).length;
    return Math.max(Math.ceil(s.length / 4.3), Math.ceil(wordCount * 1.35));
  }

  // Tarifs Gemini API, par million de tokens (USD), relevés en décembre 2026.
  const PRICES = [
    { id: 'hydrogen', name: 'Gemini 4 Hydrogen', input: 1.5, output: 7.5 },
    { id: 'flash', name: 'Gemini 3.8 Flash', input: 0.75, output: 3.75 },
    { id: 'neon', name: 'Gemini 4 Neon', input: 3, output: 15 },
    { id: 'carbon', name: 'Gemini 4 Carbon', input: 4, output: 20 },
  ];

  function toText(fragment) {
    const div = document.createElement('div');
    // <br> et fins de bloc valent un espace : sinon « Batch 2<br>10 fichiers »
    // se recolle en « 210 fichiers ».
    div.innerHTML = String(fragment)
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/(p|div|li|ul|ol|h[1-6]|tr|blockquote)>/gi, ' ');
    return (div.textContent || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function matchDate(raw) {
    const fr = DATE_FR.exec(raw);
    if (fr && MONTHS[fr[2].toLowerCase().replace('.', '')] !== undefined) {
      return {
        lang: 'fr',
        index: fr.index,
        end: fr.index + fr[0].length,
        year: +fr[3],
        month: MONTHS[fr[2].toLowerCase().replace('.', '')],
        day: +fr[1],
        hour: +fr[4],
        minute: +fr[5],
        second: +(fr[6] || 0),
      };
    }
    const en = DATE_EN.exec(raw);
    if (en && MONTHS[en[1].toLowerCase()] !== undefined) {
      let hour = +en[4];
      const ampm = (en[7] || '').toUpperCase();
      if (ampm === 'PM' && hour < 12) hour += 12;
      if (ampm === 'AM' && hour === 12) hour = 0;
      return {
        lang: 'en',
        index: en.index,
        end: en.index + en[0].length,
        year: +en[3],
        month: MONTHS[en[1].toLowerCase()],
        day: +en[2],
        hour,
        minute: +en[5],
        second: +(en[6] || 0),
      };
    }
    return null;
  }

  function classify(headText) {
    const t = headText.toLowerCase();
    if (/^prompt\b/.test(t)) return 'prompt';
    if (/^discussion ajout/.test(t)) return 'prompt';
    if (/canvas/.test(t)) return 'canvas';
    if (/^commentaires/.test(t)) return 'comments';
    if (/^application utilisee|^application utilisée/.test(t)) return 'app';
    if (/^brouillon/.test(t)) return 'draft';
    return 'other';
  }

  /** Extrait toutes les entrées d'une page MonActivité.html. */
  function parseActivity(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const outerCells = doc.querySelectorAll('.outer-cell');
    const rows = [];
    let frDates = 0;
    let enDates = 0;

    outerCells.forEach((outer) => {
      const cells = outer.querySelectorAll('.content-cell');
      let cell = null;
      for (const c of cells) {
        if (c.classList.contains('mdl-typography--body-1') && !c.classList.contains('mdl-typography--text-right')) {
          cell = c;
          break;
        }
      }
      if (!cell) return;

      const raw = cell.innerHTML;
      const date = matchDate(raw);
      if (!date) return;
      if (date.lang === 'fr') frDates++;
      else enDates++;

      const headRaw = raw.slice(0, date.index);
      let headText = toText(headRaw);
      const attachMatch = headText.match(/(\d+)\s+fichiers?\s+joints?/i);
      const attachments = attachMatch ? +attachMatch[1] : 0;
      headText = headText.replace(/\s*\d+\s+fichiers?\s+joints?\.?/gi, ' ').replace(/\s+/g, ' ').trim();

      const kind = classify(headText);
      let text = headText;
      if (kind === 'prompt') {
        text = headText.replace(/^\s*(prompt|discussion ajoutée à partir du lien)\s*:\s*/i, '').trim();
      }

      const bodyText = toText(raw.slice(date.end));
      const conv = /gemini\.google\.com\/app\/([0-9a-z]+)/i.exec(outer.innerHTML);

      rows.push({
        kind,
        text,
        headText,
        body: bodyText,
        attachments,
        conv: conv ? conv[1] : null,
        date: new Date(date.year, date.month, date.day, date.hour, date.minute, date.second),
        hour: date.hour,
      });
    });

    // la langue des dates de l'export sert d'indice pour l'interface
    rows.langHint = enDates > frDates ? 'en' : 'fr';
    return rows;
  }

  function dateKey(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function mean(list) {
    return list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;
  }

  function buildStats(rows) {
    const prompts = rows
      .filter((r) => r.kind === 'prompt' && r.text.length > 0)
      .sort((a, b) => a.date - b.date);

    if (!prompts.length) {
      throw new Error("Aucun prompt trouvé dans ce fichier. Vérifie qu'il s'agit bien de MonActivité.html (applications Gemini).");
    }

    const userWordLists = prompts.map((p) => words(p.text));
    const bodyWordCounts = prompts.map((p) => words(p.body).length);
    const userWords = userWordLists.reduce((a, l) => a + l.length, 0);
    const respWords = bodyWordCounts.reduce((a, c) => a + c, 0);

    // records mesurés en mots : une réponse pleine de caractères combinés peut
    // être « longue » sans contenir un seul mot.
    let promptIdx = 0;
    let respIdx = 0;
    prompts.forEach((p, i) => {
      if (userWordLists[i].length > userWordLists[promptIdx].length) promptIdx = i;
      if (bodyWordCounts[i] > bodyWordCounts[respIdx]) respIdx = i;
    });
    const longestPrompt = prompts[promptIdx];
    const longestResp = prompts[respIdx];

    const first = prompts[0].date;
    const last = prompts[prompts.length - 1].date;
    const spanDays = Math.round((new Date(last.getFullYear(), last.getMonth(), last.getDate()) - new Date(first.getFullYear(), first.getMonth(), first.getDate())) / 86400000) + 1;

    const dayCounts = new Map();
    prompts.forEach((p) => {
      const k = dateKey(p.date);
      dayCounts.set(k, (dayCounts.get(k) || 0) + 1);
    });
    const activeDays = dayCounts.size;

    let busiestKey = null;
    let busiestCount = 0;
    dayCounts.forEach((c, k) => {
      if (c > busiestCount) { busiestCount = c; busiestKey = k; }
    });
    const busiestDate = new Date(busiestKey + 'T12:00:00');

    const keys = [...dayCounts.keys()].sort();
    let streak = 1;
    let run = 1;
    for (let i = 1; i < keys.length; i++) {
      const prev = new Date(keys[i - 1] + 'T12:00:00');
      const cur = new Date(keys[i] + 'T12:00:00');
      run = Math.round((cur - prev) / 86400000) === 1 ? run + 1 : 1;
      if (run > streak) streak = run;
    }
    if (!keys.length) streak = 0;

    const hourHist = new Array(24).fill(0);
    const weekdayHist = new Array(7).fill(0);
    prompts.forEach((p) => {
      hourHist[p.date.getHours()]++;
      weekdayHist[(p.date.getDay() + 6) % 7]++;
    });
    let peakHour = 0;
    hourHist.forEach((c, h) => { if (c > hourHist[peakHour]) peakHour = h; });

    const prefDay = weekdayHist.indexOf(Math.max(...weekdayHist));
    const prefDayPct = (weekdayHist[prefDay] / prompts.length) * 100;

    const nightCount = hourHist.slice(0, 6).reduce((a, b) => a + b, 0);
    const nightPct = (nightCount / prompts.length) * 100;

    const monthMap = new Map();
    prompts.forEach((p) => {
      const k = p.date.getFullYear() * 100 + p.date.getMonth();
      monthMap.set(k, (monthMap.get(k) || 0) + 1);
    });
    const months = [];
    let cursor = new Date(first.getFullYear(), first.getMonth(), 1);
    const lastMonth = new Date(last.getFullYear(), last.getMonth(), 1);
    while (cursor <= lastMonth) {
      const k = cursor.getFullYear() * 100 + cursor.getMonth();
      months.push({ year: cursor.getFullYear(), month: cursor.getMonth(), count: monthMap.get(k) || 0 });
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    }
    let topMonth = months[0];
    months.forEach((m) => { if (m.count > topMonth.count) topMonth = m; });

    // discussions
    const convMap = new Map();
    prompts.forEach((p) => {
      if (!p.conv) return;
      if (!convMap.has(p.conv)) convMap.set(p.conv, { id: p.conv, count: 0, title: p.text });
      convMap.get(p.conv).count++;
    });
    const convs = [...convMap.values()].sort((a, b) => b.count - a.count);
    const longestConv = convs[0] || { id: null, count: 0, title: '' };
    const topConvs = convs.slice(0, 5);

    // vocabulaire
    const freq = new Map();
    userWordLists.forEach((list) => {
      list.forEach((w) => {
        if (w.length < 3 || STOP.has(w) || /^\d+$/.test(w)) return;
        if (/['’\-]/.test(w)) return; // contractions : « j'ai », « c'est », « peux-tu »
        freq.set(w, (freq.get(w) || 0) + 1);
      });
    });
    const topWords = [...freq.entries()]
      .filter(([, c]) => c > 1)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 26)
      .map(([w, c]) => ({ word: w, count: c }));

    // pièces jointes & événements annexes
    const attachRows = rows.filter((r) => r.attachments > 0);
    const attachFiles = rows.reduce((a, r) => a + r.attachments, 0);
    const canvasCount = rows.filter((r) => r.kind === 'canvas').length;
    const commentCount = rows.filter((r) => r.kind === 'comments' || r.kind === 'draft').length;

    // tokens estimés et facture théorique
    const tokensIn = prompts.reduce((a, p) => a + estimateTokens(p.text), 0);
    const tokensOut = prompts.reduce((a, p) => a + estimateTokens(p.body), 0);
    const costs = PRICES.map((m) => {
      const inputCost = (tokensIn / 1e6) * m.input;
      const outputCost = (tokensOut / 1e6) * m.output;
      return { ...m, inputCost, outputCost, total: inputCost + outputCost };
    });

    const avgPromptWords = mean(userWordLists.map((l) => l.length));
    const perActiveDay = prompts.length / activeDays;
    const promptsPerConv = convs.length ? prompts.length / convs.length : prompts.length;
    const attachRate = attachRows.length / prompts.length;

    // archétype
    let archetype;
    if (nightPct >= 20) archetype = 'night';
    else if (attachRate >= 0.12) archetype = 'archive';
    else if (avgPromptWords >= 50) archetype = 'writer';
    else if (perActiveDay >= 8) archetype = 'marathon';
    else if (promptsPerConv >= 6) archetype = 'loyal';
    else archetype = 'explorer';

    return {
      langHint: rows.langHint || 'fr',
      promptCount: prompts.length,
      totalEntries: rows.length,
      userWords,
      respWords,
      tokensIn,
      tokensOut,
      costs,
      avgPromptWords,
      ratio: userWords ? respWords / userWords : 0,
      pages: userWords / 250,
      petitPrince: userWords / 9000,
      first,
      last,
      spanDays,
      activeDays,
      perActiveDay,
      busiestDate,
      busiestCount,
      streak,
      hourHist,
      weekdayHist,
      prefDay,
      prefDayPct,
      peakHour,
      peakHourCount: hourHist[peakHour],
      nightCount,
      nightPct,
      months,
      topMonth,
      conversations: convs.length,
      longestConv,
      topConvs,
      topWords,
      signature: topWords[0] ? topWords[0].word : '',
      attachEntries: attachRows.length,
      attachFiles,
      canvasCount,
      commentCount,
      longestPrompt,
      longestResp,
      longestPromptWords: userWordLists[promptIdx].length,
      longestRespWords: bodyWordCounts[respIdx],
      promptsPerConv,
      archetype,
      dayCounts,
    };
  }

  /** Choisit le fichier d'activité le plus riche parmi des textes HTML. */
  function pickActivity(htmlTexts) {
    let best = null;
    let bestScore = -1;
    htmlTexts.forEach(({ name, html }) => {
      const score = (html.match(/outer-cell/g) || []).length;
      if (score > bestScore) { bestScore = score; best = { name, html, score }; }
    });
    if (!best || best.score === 0) return null;
    return best;
  }

  window.GWAnalytics = { parseActivity, buildStats, pickActivity, estimateTokens, PRICES };
})();
