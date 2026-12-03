/* ------------------------------------------------------------------
   story.js — construit les cartes du story (15 écrans) à partir des stats.
   Le texte est bilingue ; les chiffres passent par i18n.
   ------------------------------------------------------------------ */
(function () {
  'use strict';

  const I = window.GWI18n;

  const esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function excerpt(text, max) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (t.length <= max) return t;
    const cut = t.slice(0, max);
    const at = cut.lastIndexOf(' ');
    return cut.slice(0, at > max * 0.55 ? at : max).trim() + '…';
  }

  const ARCH = {
    fr: {
      night: ['Le Veilleur Nocturne', "Tu écris quand la ville dort. Une bonne part de tes prompts arrive entre minuit et l'aube."],
      archive: ["L'Archiviste", 'Tu fournis le dossier avant la question : fichiers joints, captures, PDF. Gemini n’a pas eu à deviner.'],
      writer: ['Le Romancier de Prompt', 'Tes prompts sont des briefs : contexte, contraintes, format. Rien n’est laissé au hasard.'],
      marathon: ['Le Marathonien', 'Tu enchaînes. Gemini est devenu un réflexe quotidien, pas un outil qu’on ouvre une fois par mois.'],
      loyal: ['Le Fidèle', 'Peu de discussions, mais très longues : tu ouvres un fil et tu le tiens jusqu’au bout.'],
      explorer: ["L'Explorateur", 'Un fil par curiosité, un détour, puis un autre sujet. Ton année ressemble à un cabinet de curiosités.'],
    },
    en: {
      night: ['The Night Owl', 'You write when the city sleeps. A big share of your prompts lands between midnight and dawn.'],
      archive: ['The Archivist', 'You bring the evidence before the question: attachments, screenshots, PDFs. Gemini never had to guess.'],
      writer: ['The Prompt Novelist', 'Your prompts are briefs: context, constraints, format. Nothing is left to chance.'],
      marathon: ['The Marathoner', 'You chain them. Gemini became a daily reflex, not a tool you open once a month.'],
      loyal: ['The Loyalist', 'Few conversations, but very long ones: you open a thread and see it through.'],
      explorer: ['The Explorer', 'One thread per curiosity, a detour, then another topic. Your year is a cabinet of curiosities.'],
    },
  };

  const COPY = {
    fr: {
      introKicker: (s) => `RÉCAP ${s.first.getFullYear()} – ${s.last.getFullYear()}`,
      introTitle: 'Ton année<br>avec Gemini',
      introSub: (s) => `Du ${I.dateLong(s.first)} au ${I.dateLong(s.last)}.`,
      cadenceKicker: '01 · LA CADENCE',
      cadenceUnit: 'prompts / jour actif',
      cadenceSub: (s) =>
        `Tu as écrit ${I.fmt(s.promptCount)} prompts sur ${I.fmt(s.activeDays)} jours, du ${I.dateShort(s.first)} au ${I.dateShort(s.last)}.`,
      cadenceStats: (s) => [
        [I.fmt(s.activeDays), 'jours actifs'],
        [I.fmt(s.spanDays), 'jours couverts'],
        [I.fmt(s.totalEntries), 'événements'],
      ],
      wordsKicker: '02 · LES MOTS',
      wordsTitle: 'Tu as écrit',
      wordsUnit: 'mots',
      wordsSub: (s) =>
        `≈ ${I.fmt(s.pages)} pages A4 — soit ${I.fmt1(s.petitPrince)} fois <i>Le Petit Prince</i>.`,
      wordsCard: (s) => `Longueur moyenne d’un prompt : <b>${I.fmt(s.avgPromptWords)} mots</b>`,
      replyKicker: '03 · LE RETOUR',
      replyTitle: 'Gemini t’a rendu',
      replyUnit: 'mots',
      replySub: (s) => `${I.fmt1(s.ratio)} fois plus que toi. Tu demandes peu, tu reçois beaucoup.`,
      hourKicker: '04 · LE RYTHME',
      hourTitle: (s) => `Ton pic : ${I.hour(s.peakHour)}`,
      hourSub: (s) =>
        `${I.fmt(s.peakHourCount)} prompts à cette heure-là · seulement ${I.fmt(s.nightPct)} % entre minuit et 6 h.`,
      weekKicker: '05 · LA SEMAINE',
      weekTitle: (s) => `Le ${I.weekdayLong(s.prefDay)} est ton jour.`,
      weekSub: (s) => `${I.fmt(s.weekdayHist[s.prefDay])} prompts, ${I.fmt(s.prefDayPct)} % de ton année.`,
      streakKicker: '06 · LA CONSTANCE',
      streakUnit: 'jours d’affilée',
      streakSub: (s) => `Tu as écrit ${I.fmt(s.activeDays)} jours sur ${I.fmt(s.spanDays)}.`,
      streakCard: (s) => `Record : <b>${I.fmt(s.busiestCount)} prompts</b> le ${I.dateShort(s.busiestDate)}`,
      chatsKicker: '07 · LES DISCUSSIONS',
      chatsUnit: 'discussions',
      chatsSub: (s) => `La plus longue en compte ${I.fmt(s.longestConv.count)}. Elle a commencé par :`,
      convsKicker: '08 · TES FAVORIS',
      convsTitle: 'Tes 5 plus longues discussions.',
      convsUnit: 'prompts',
      filesKicker: '09 · LES DOSSIERS',
      filesUnit: 'fichiers joints',
      filesSub: (s) => `dans ${I.fmt(s.attachEntries)} de tes prompts.`,
      filesCard: (s) => `<b>${I.fmt(s.canvasCount)}</b> canvas · <b>${I.fmt(s.commentCount)}</b> annotations`,
      cloudKicker: '10 · TON VOCABULAIRE',
      cloudTitle: (s) => `Mot signature : ${esc(s.signature || '—')}.`,
      cloudFoot: 'Mots vides et termes de code mis de côté.',
      recordsKicker: '11 · LE MUSÉE',
      recordsTitle: 'Tes records.',
      recordPrompt: 'Prompt le plus long',
      recordReply: 'Réponse la plus longue',
      recordUnit: 'mots',
      monthKicker: '12 · LE CALENDRIER',
      monthTitle: (s) => `${I.cap(I.monthLong(s.topMonth.year, s.topMonth.month))} : ton mois record.`,
      monthSub: (s) => `${I.fmt(s.topMonth.count)} prompts ce mois-là.`,
      portraitKicker: '13 · TON PORTRAIT',
      priceKicker: '14 · LA FACTURE',
      priceTitle: 'Ce que ça aurait coûté.',
      priceUnit: 'avec Gemini 4 Hydrogen · USD',
      priceSub: (s) =>
        `≈ ${I.fmt(s.tokensOut)} tokens de réponses et ${I.fmt(s.tokensIn)} de prompts — tarif ${I.fixed2(s.costs[0].input)} $ / ${I.fixed2(s.costs[0].output)} $ par million.`,
      priceFoot: 'Estimation à ~4,3 caractères par token, hors tokens de réflexion et hors cache.',
      finaleKicker: 'ÉPILOGUE',
      finaleTitle: 'Voilà<br>ton année.',
      summary: (s, arch) => [
        ['Prompts', I.fmt(s.promptCount)],
        ['Mots écrits', I.fmt(s.userWords)],
        ['Discussions', I.fmt(s.conversations)],
        ['Jours actifs', I.fmt(s.activeDays)],
        ['Heure de pointe', I.hour(s.peakHour)],
        ['Mot signature', esc(s.signature || '—')],
        ['Coût estimé', I.money(s.costs[0].total)],
        ['Profil', esc(arch[0])],
      ],
      chronotype: { morning: 'Matinal', afternoon: 'Diurne', evening: 'Du soir', night: 'Nocturne' },
      chronotypeChip: (s, label) => `<b>${label}</b> · pic à ${I.hour(s.peakHour)}`,
      cadenceChip: (s) => `<b>${I.fmt1(s.perActiveDay)} prompts</b> par jour actif`,
      streakChip: (s) => `<b>${I.fmt(s.streak)} jours</b> d’affilée`,
      filesChip: (s) => `<b>${I.fmt(s.attachFiles)} fichiers</b> joints`,
    },
    en: {
      introKicker: (s) => `${s.first.getFullYear()} – ${s.last.getFullYear()} IN REVIEW`,
      introTitle: 'Your year<br>with Gemini',
      introSub: (s) => `From ${I.dateLong(s.first)} to ${I.dateLong(s.last)}.`,
      cadenceKicker: '01 · CADENCE',
      cadenceUnit: 'prompts / active day',
      cadenceSub: (s) =>
        `You wrote ${I.fmt(s.promptCount)} prompts across ${I.fmt(s.activeDays)} days, from ${I.dateShort(s.first)} to ${I.dateShort(s.last)}.`,
      cadenceStats: (s) => [
        [I.fmt(s.activeDays), 'active days'],
        [I.fmt(s.spanDays), 'days covered'],
        [I.fmt(s.totalEntries), 'events'],
      ],
      wordsKicker: '02 · THE WORDS',
      wordsTitle: 'You wrote',
      wordsUnit: 'words',
      wordsSub: (s) =>
        `That’s ≈ ${I.fmt(s.pages)} A4 pages — ${I.fmt1(s.petitPrince)}× <i>The Little Prince</i>.`,
      wordsCard: (s) => `Average prompt length: <b>${I.fmt(s.avgPromptWords)} words</b>`,
      replyKicker: '03 · THE RETURN',
      replyTitle: 'Gemini gave back',
      replyUnit: 'words',
      replySub: (s) => `${I.fmt1(s.ratio)}× more than you. You ask little, you receive a lot.`,
      hourKicker: '04 · RHYTHM',
      hourTitle: (s) => `Your peak: ${I.hour(s.peakHour)}`,
      hourSub: (s) =>
        `${I.fmt(s.peakHourCount)} prompts at that hour · only ${I.fmt(s.nightPct)}% between midnight and 6 am.`,
      weekKicker: '05 · THE WEEK',
      weekTitle: (s) => `${I.cap(I.weekdayLong(s.prefDay))} is your day.`,
      weekSub: (s) => `${I.fmt(s.weekdayHist[s.prefDay])} prompts, ${I.fmt(s.prefDayPct)}% of your year.`,
      streakKicker: '06 · CONSISTENCY',
      streakUnit: 'days in a row',
      streakSub: (s) => `You showed up ${I.fmt(s.activeDays)} days out of ${I.fmt(s.spanDays)}.`,
      streakCard: (s) => `Record: <b>${I.fmt(s.busiestCount)} prompts</b> on ${I.dateShort(s.busiestDate)}`,
      chatsKicker: '07 · CONVERSATIONS',
      chatsUnit: 'conversations',
      chatsSub: (s) => `Your longest one holds ${I.fmt(s.longestConv.count)}. It started with:`,
      convsKicker: '08 · YOUR FAVOURITES',
      convsTitle: 'Your 5 longest conversations.',
      convsUnit: 'prompts',
      filesKicker: '09 · THE EVIDENCE',
      filesUnit: 'files attached',
      filesSub: (s) => `across ${I.fmt(s.attachEntries)} of your prompts.`,
      filesCard: (s) => `<b>${I.fmt(s.canvasCount)}</b> canvases · <b>${I.fmt(s.commentCount)}</b> annotations`,
      cloudKicker: '10 · YOUR WORDS',
      cloudTitle: (s) => `Signature word: ${esc(s.signature || '—')}.`,
      cloudFoot: 'Stop words and code terms set aside.',
      recordsKicker: '11 · THE MUSEUM',
      recordsTitle: 'Your records.',
      recordPrompt: 'Longest prompt',
      recordReply: 'Longest response',
      recordUnit: 'words',
      monthKicker: '12 · THE CALENDAR',
      monthTitle: (s) => `${I.cap(I.monthLong(s.topMonth.year, s.topMonth.month))}: your biggest month.`,
      monthSub: (s) => `${I.fmt(s.topMonth.count)} prompts that month.`,
      portraitKicker: '13 · YOUR PORTRAIT',
      priceKicker: '14 · THE BILL',
      priceTitle: 'What it would have cost.',
      priceUnit: 'with Gemini 4 Hydrogen · USD',
      priceSub: (s) =>
        `≈ ${I.fmt(s.tokensOut)} response tokens and ${I.fmt(s.tokensIn)} prompt tokens — ${I.fixed2(s.costs[0].input)} / ${I.fixed2(s.costs[0].output)} $ per million.`,
      priceFoot: 'Estimated at ~4.3 characters per token, excluding thinking tokens and cache.',
      finaleKicker: 'EPILOGUE',
      finaleTitle: 'That was<br>your year.',
      summary: (s, arch) => [
        ['Prompts', I.fmt(s.promptCount)],
        ['Words written', I.fmt(s.userWords)],
        ['Conversations', I.fmt(s.conversations)],
        ['Active days', I.fmt(s.activeDays)],
        ['Peak hour', I.hour(s.peakHour)],
        ['Signature word', esc(s.signature || '—')],
        ['Estimated cost', I.money(s.costs[0].total)],
        ['Profile', esc(arch[0])],
      ],
      chronotype: { morning: 'Morning person', afternoon: 'Afternoon person', evening: 'Evening person', night: 'Night owl' },
      chronotypeChip: (s, label) => `<b>${label}</b> · peak at ${I.hour(s.peakHour)}`,
      cadenceChip: (s) => `<b>${I.fmt1(s.perActiveDay)} prompts</b> per active day`,
      streakChip: (s) => `<b>${I.fmt(s.streak)} days</b> in a row`,
      filesChip: (s) => `<b>${I.fmt(s.attachFiles)} files</b> attached`,
    },
  };

  const unit = (txt) => `<span class="s-unit">${txt}</span>`;
  const big = (value, delay, decimals) => {
    const len = (decimals ? I.fmt1(value) : I.fmt(Math.round(value))).replace(/\D/g, '').length;
    const size = len >= 6 ? ' is-xlong' : len === 5 ? ' is-long' : len === 4 ? ' is-mid' : '';
    return `<span class="s-big${size}" data-num="${value}" data-dec="${decimals ? 1 : 0}" style="--d:${delay}s">0</span>`;
  };

  function hourChart(s) {
    const max = Math.max(1, ...s.hourHist);
    const cols = s.hourHist
      .map((c, h) => {
        const hgt = Math.max(3, (c / max) * 100);
        const peak = h === s.peakHour ? ' is-peak' : '';
        return `<span class="hcol${peak}" title="${I.hour(h)} · ${I.fmt(c)}"><i style="height:${hgt}%"></i></span>`;
      })
      .join('');
    const labels = s.hourHist
      .map((c, h) => `<span>${h % 6 === 0 ? h : ''}</span>`)
      .join('');
    return `<div class="s-hours anim" style="--d:.18s">${cols}</div><div class="s-hourlabels">${labels}</div>`;
  }

  function weekChart(s) {
    const max = Math.max(1, ...s.weekdayHist);
    return `<div class="s-week anim" style="--d:.18s">${s.weekdayHist
      .map((c, i) => {
        const hgt = Math.max(4, (c / max) * 100);
        const peak = c === max ? ' is-peak' : '';
        return `<span class="wcol${peak}"><i style="height:${hgt}%"></i><b>${I.weekdayShort(i).slice(0, 3)}</b></span>`;
      })
      .join('')}</div>`;
  }

  function monthChart(s) {
    const max = Math.max(1, ...s.months.map((m) => m.count));
    return `<div class="s-months anim" style="--d:.18s">${s.months
      .map((m) => {
        const hgt = Math.max(3, (m.count / max) * 100);
        const peak = m.year === s.topMonth.year && m.month === s.topMonth.month ? ' is-peak' : '';
        const showLabel = m === s.months[0] || m.month % 3 === 0;
        return `<span class="mcol${peak}" title="${I.monthLong(m.year, m.month)} · ${I.fmt(m.count)}">
          <i style="height:${hgt}%"></i><b>${showLabel ? I.monthShort(m.month) : ''}</b></span>`;
      })
      .join('')}</div>`;
  }

  function convRows(s) {
    const max = Math.max(1, s.topConvs[0] ? s.topConvs[0].count : 1);
    return `<ul class="s-rows anim" style="--d:.18s">${s.topConvs
      .map(
        (c) => `<li>
          <span class="s-rows__l">${esc(excerpt(c.title, 58))}</span>
          <span class="s-rows__n">${I.fmt(c.count)}</span>
          <span class="s-rows__track"><i style="width:${Math.max(6, (c.count / max) * 100)}%"></i></span>
        </li>`
      )
      .join('')}</ul>`;
  }

  function cloud(s) {
    if (!s.topWords.length) return '';
    const max = s.topWords[0].count;
    const min = s.topWords[s.topWords.length - 1].count;
    return `<div class="s-cloud anim" style="--d:.18s">${s.topWords
      .slice(0, 20)
      .map((w, i) => {
        const t = max === min ? 0.5 : (w.count - min) / (max - min);
        const size = 0.85 + t * 1.35;
        return `<span class="cw cw--${i < 3 ? 1 : i < 8 ? 2 : 3}" style="font-size:${size.toFixed(2)}rem;transition-delay:${(i * 0.03).toFixed(2)}s" title="${I.fmt(w.count)}">${esc(w.word)}</span>`;
      })
      .join('')}</div>`;
  }

  function build(s, lang) {
    const c = COPY[lang] || COPY.fr;
    const arch = (ARCH[lang] || ARCH.fr)[s.archetype] || (ARCH[lang] || ARCH.fr).explorer;
    const daypart = s.peakHour < 5 ? 'night' : s.peakHour < 11 ? 'morning' : s.peakHour < 17 ? 'afternoon' : s.peakHour < 22 ? 'evening' : 'night';

    const traits = [
      c.chronotypeChip(s, c.chronotype[daypart]),
      c.cadenceChip(s),
      c.streakChip(s),
    ];
    if (s.attachFiles > 0) traits.push(c.filesChip(s));

    const slides = [
      {
        id: 'intro',
        duration: 6200,
        theme: 1,
        html: `<div class="s-hero">
          <p class="s-kicker anim">${esc(c.introKicker(s))}</p>
          <h2 class="s-title anim" style="--d:.08s">${c.introTitle}</h2>
          <div class="s-bigwrap anim" style="--d:.16s">${big(s.promptCount, 0.2)}${unit(esc(I.plural(s.promptCount, 'prompt', 'prompts')))}</div>
          <p class="s-sub anim" style="--d:.28s">${esc(c.introSub(s))}</p>
        </div>`,
      },
      {
        id: 'cadence',
        duration: 7000,
        theme: 2,
        html: `<p class="s-kicker anim">${esc(c.cadenceKicker)}</p>
          <div class="s-bigwrap anim" style="--d:.08s">${big(s.perActiveDay, 0.12, true)}${unit(esc(c.cadenceUnit))}</div>
          <p class="s-sub anim" style="--d:.2s">${esc(c.cadenceSub(s))}</p>
          <div class="s-stats anim" style="--d:.28s">${c
            .cadenceStats(s)
            .map(([v, l]) => `<div><b>${v}</b><span>${esc(l)}</span></div>`)
            .join('')}</div>`,
      },
      {
        id: 'words',
        duration: 6800,
        theme: 3,
        html: `<p class="s-kicker anim">${esc(c.wordsKicker)}</p>
          <h2 class="s-title anim" style="--d:.05s">${esc(c.wordsTitle)}</h2>
          <div class="s-bigwrap anim" style="--d:.12s">${big(s.userWords, 0.16)}${unit(esc(c.wordsUnit))}</div>
          <p class="s-sub anim" style="--d:.24s">${c.wordsSub(s)}</p>
          <div class="s-card anim" style="--d:.3s">${c.wordsCard(s)}</div>`,
      },
      {
        id: 'reply',
        duration: 6500,
        theme: 4,
        html: `<p class="s-kicker anim">${esc(c.replyKicker)}</p>
          <h2 class="s-title anim" style="--d:.05s">${esc(c.replyTitle)}</h2>
          <div class="s-bigwrap anim" style="--d:.12s">${big(s.respWords, 0.16)}${unit(esc(c.replyUnit))}</div>
          <p class="s-sub anim" style="--d:.24s">${esc(c.replySub(s))}</p>`,
      },
      {
        id: 'hour',
        duration: 7600,
        theme: 5,
        html: `<p class="s-kicker anim">${esc(c.hourKicker)}</p>
          <h2 class="s-title anim" style="--d:.05s">${esc(c.hourTitle(s))}</h2>
          ${hourChart(s)}
          <p class="s-sub anim" style="--d:.26s">${esc(c.hourSub(s))}</p>`,
      },
      {
        id: 'week',
        duration: 7000,
        theme: 6,
        html: `<p class="s-kicker anim">${esc(c.weekKicker)}</p>
          <h2 class="s-title anim" style="--d:.05s">${esc(c.weekTitle(s))}</h2>
          ${weekChart(s)}
          <p class="s-sub anim" style="--d:.26s">${esc(c.weekSub(s))}</p>`,
      },
      {
        id: 'streak',
        duration: 7200,
        theme: 1,
        html: `<p class="s-kicker anim">${esc(c.streakKicker)}</p>
          <div class="s-bigwrap anim" style="--d:.08s">${big(s.streak, 0.12)}${unit(esc(c.streakUnit))}</div>
          <p class="s-sub anim" style="--d:.2s">${esc(c.streakSub(s))}</p>
          <div class="s-card anim" style="--d:.28s">${c.streakCard(s)}</div>`,
      },
      {
        id: 'chats',
        duration: 8000,
        theme: 3,
        html: `<p class="s-kicker anim">${esc(c.chatsKicker)}</p>
          <div class="s-bigwrap anim" style="--d:.08s">${big(s.conversations, 0.12)}${unit(esc(c.chatsUnit))}</div>
          <p class="s-sub anim" style="--d:.2s">${esc(c.chatsSub(s))}</p>
          <blockquote class="s-quote anim" style="--d:.28s">${esc(excerpt(s.longestConv.title, 150))}</blockquote>`,
      },
      {
        id: 'convs',
        duration: 8200,
        theme: 5,
        html: `<p class="s-kicker anim">${esc(c.convsKicker)}</p>
          <h2 class="s-title s-title--sm anim" style="--d:.05s">${esc(c.convsTitle)}</h2>
          ${convRows(s)}`,
      },
      {
        id: 'files',
        duration: 6800,
        theme: 6,
        html: `<p class="s-kicker anim">${esc(c.filesKicker)}</p>
          <div class="s-bigwrap anim" style="--d:.08s">${big(s.attachFiles, 0.12)}${unit(esc(c.filesUnit))}</div>
          <p class="s-sub anim" style="--d:.2s">${esc(c.filesSub(s))}</p>
          <div class="s-card anim" style="--d:.28s">${c.filesCard(s)}</div>`,
      },
      {
        id: 'cloud',
        duration: 7400,
        theme: 2,
        html: `<p class="s-kicker anim">${esc(c.cloudKicker)}</p>
          <h2 class="s-title s-title--sm anim" style="--d:.05s">${c.cloudTitle(s)}</h2>
          ${cloud(s)}
          <p class="s-foot anim" style="--d:.3s">${esc(c.cloudFoot)}</p>`,
      },
      {
        id: 'records',
        duration: 8200,
        theme: 4,
        html: `<p class="s-kicker anim">${esc(c.recordsKicker)}</p>
          <h2 class="s-title anim" style="--d:.05s">${esc(c.recordsTitle)}</h2>
          <div class="s-card s-card--record anim" style="--d:.14s">
            <span class="s-card__k">${esc(c.recordPrompt)}</span>
            <b>${I.fmt(s.longestPromptWords)} <small>${esc(c.recordUnit)}</small></b>
            <p>${esc(excerpt(s.longestPrompt.text, 120))}</p>
          </div>
          <div class="s-card s-card--record anim" style="--d:.22s">
            <span class="s-card__k">${esc(c.recordReply)}</span>
            <b>${I.fmt(s.longestRespWords)} <small>${esc(c.recordUnit)}</small></b>
            <p>${esc(excerpt(s.longestResp.body, 120))}</p>
          </div>`,
      },
      {
        id: 'month',
        duration: 7600,
        theme: 1,
        html: `<p class="s-kicker anim">${esc(c.monthKicker)}</p>
          <h2 class="s-title anim" style="--d:.05s">${esc(c.monthTitle(s))}</h2>
          ${monthChart(s)}
          <p class="s-sub anim" style="--d:.26s">${esc(c.monthSub(s))}</p>`,
      },
      {
        id: 'portrait',
        duration: 8200,
        theme: 3,
        html: `<p class="s-kicker anim">${esc(c.portraitKicker)}</p>
          <h2 class="s-portrait anim" style="--d:.06s">${esc(arch[0])}</h2>
          <p class="s-sub anim" style="--d:.14s">${esc(arch[1])}</p>
          <div class="s-chips anim" style="--d:.24s">${traits.map((t) => `<span>${t}</span>`).join('')}</div>`,
      },
      {
        id: 'cost',
        duration: 9000,
        theme: 6,
        html: `<p class="s-kicker anim">${esc(c.priceKicker)}</p>
          <h2 class="s-title s-title--sm anim" style="--d:.05s">${esc(c.priceTitle)}</h2>
          <div class="s-bigwrap anim" style="--d:.12s">
            <span class="s-big is-mid" data-num="${s.costs[0].total}" data-fmt="money" style="--d:.12s">${I.money(s.costs[0].total)}</span>
            ${unit(esc(c.priceUnit))}
          </div>
          <p class="s-sub anim" style="--d:.2s">${esc(c.priceSub(s))}</p>
          <ul class="s-prices anim" style="--d:.26s">${s.costs
            .map(
              (m, i) => `<li class="${i === 0 ? 'is-head' : ''}">
                <span class="s-prices__n">${esc(m.name)}</span>
                <span class="s-prices__r">${I.money(m.input)} / ${I.money(m.output)}</span>
                <b>${I.money(m.total)}</b>
              </li>`
            )
            .join('')}</ul>
          <p class="s-foot anim" style="--d:.32s">${esc(c.priceFoot)}</p>`,
      },
      {
        id: 'finale',
        duration: 0,
        theme: 5,
        html: `<p class="s-kicker anim">${esc(c.finaleKicker)}</p>
          <h2 class="s-title anim" style="--d:.05s">${c.finaleTitle}</h2>
          <dl class="s-sum anim" style="--d:.14s">${c
            .summary(s, arch)
            .map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`)
            .join('')}</dl>
          <div class="s-actions anim" style="--d:.24s">
            <button class="btn btn--primary" type="button" data-act="copy">${esc(I.t('finale.copy'))}</button>
            <button class="btn" type="button" data-act="replay">${esc(I.t('finale.replay'))}</button>
            <button class="btn btn--ghost" type="button" data-act="new">${esc(I.t('finale.new'))}</button>
          </div>
          <p class="s-foot anim" style="--d:.3s">${esc(I.t('finale.privacy'))}</p>`,
      },
    ];

    return slides;
  }

  function summaryText(s, lang) {
    const c = COPY[lang] || COPY.fr;
    const arch = (ARCH[lang] || ARCH.fr)[s.archetype] || (ARCH[lang] || ARCH.fr).explorer;
    const sep = lang === 'fr' ? ' : ' : ': ';
    const lines = c.summary(s, arch).map(([k, v]) => k + sep + String(v).replace(/<[^>]+>/g, ''));
    return ['Gemini Wrapped', ...lines, `${I.dateShort(s.first)} → ${I.dateShort(s.last)}`].join('\n');
  }

  window.GWStory = { build, summaryText, excerpt };
})();
