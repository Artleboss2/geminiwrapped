/* ------------------------------------------------------------------
   i18n.js — chaînes d'interface et formats localisés (FR / EN).
   Aucun stockage : la langue vit en mémoire, rien n'est persisté.
   ------------------------------------------------------------------ */
(function () {
  'use strict';

  const STR = {
    fr: {
      'brand.local': '100 % local',
      'landing.kicker': 'Rétrospective privée · sans compte · sans serveur',
      'landing.lede':
        "Toute ton année avec Gemini, calculée depuis ton export Google Takeout. Tout reste dans ton navigateur : aucun fichier n'est envoyé.",
      'landing.dropTitle': 'Dépose ton fichier .zip Takeout',
      'landing.dropHint': 'ou clique pour choisir un fichier — .html accepté aussi',
      'landing.fine':
        "On cherche MonActivité.html dans Takeout / Mon activité / applications Gemini. Takeout découpé en plusieurs .zip ? Dépose toutes les parties d'un coup.",
      'landing.trust1': 'Aucun envoi réseau',
      'landing.trust2': 'Fonctionne hors ligne',
      'landing.trust3': "Rien n'est stocké",
      'story.meta': 'Ton récap',
      'story.hint': 'Appuie pour avancer · maintiens pour mettre en pause',
      'story.pause': 'Mettre en pause',
      'story.play': 'Reprendre',
      'story.prev': 'Précédent',
      'story.next': 'Suivant',
      'story.notice': "C'est la fin — rejoue ou dépose un autre export.",
      'status.zip': 'Lecture de {name} ({size})…',
      'status.unzip': 'Décompression de {n} fichier(s) HTML…',
      'status.finding': 'Recherche de ton activité Gemini…',
      'status.parsing': 'Lecture de tes prompts…',
      'status.computing': 'Calcul de ton année ({n} événements)…',
      'status.html': 'Lecture de {name}…',
      'err.noHtml':
        'Aucun fichier HTML trouvé. Dépose le .zip Takeout ou le fichier MonActivité.html directement.',
      'err.notActivity':
        "Ce fichier ne ressemble pas à un export d'activité Gemini. Cherche Takeout / Mon activité / applications Gemini / MonActivité.html.",
      'err.noRows': 'Aucune activité lisible dans ce fichier.',
      'err.noPrompts':
        "Aucun prompt trouvé. Vérifie qu'il s'agit bien de MonActivité.html (applications Gemini).",
      'err.generic': 'Une erreur est survenue pendant la lecture du fichier.',
      'finale.copy': 'Copier mon résumé',
      'finale.copied': 'Copié ✓',
      'finale.replay': 'Rejouer',
      'finale.new': 'Nouvel export',
      'finale.privacy': "Rien n'a quitté ton ordinateur. Aucune requête, aucun cookie, aucun compte.",
    },
    en: {
      'brand.local': '100% local',
      'landing.kicker': 'Private recap · no account · no server',
      'landing.lede':
        'Your whole year with Gemini, computed from your Google Takeout export. Everything stays in your browser: no file is ever uploaded.',
      'landing.dropTitle': 'Drop your Takeout .zip file',
      'landing.dropHint': 'or click to pick a file — .html works too',
      'landing.fine':
        'We look for MonActivité.html under Takeout / My Activity / Gemini Apps. Takeout split in several .zip files? Drop every part at once.',
      'landing.trust1': 'No network calls',
      'landing.trust2': 'Works offline',
      'landing.trust3': 'Nothing stored',
      'story.meta': 'Your recap',
      'story.hint': 'Tap to advance · hold to pause',
      'story.pause': 'Pause',
      'story.play': 'Resume',
      'story.prev': 'Previous',
      'story.next': 'Next',
      'story.notice': "That's the end — replay or drop another export.",
      'status.zip': 'Reading {name} ({size})…',
      'status.unzip': 'Unzipping {n} HTML file(s)…',
      'status.finding': 'Looking for your Gemini activity…',
      'status.parsing': 'Reading your prompts…',
      'status.computing': 'Crunching your year ({n} events)…',
      'status.html': 'Reading {name}…',
      'err.noHtml': 'No HTML file found. Drop the Takeout .zip or the MonActivité.html file directly.',
      'err.notActivity':
        'This file does not look like a Gemini activity export. Look for Takeout / My Activity / Gemini Apps / MonActivité.html.',
      'err.noRows': 'No readable activity in this file.',
      'err.noPrompts': 'No prompt found. Make sure this is MonActivité.html (Gemini Apps).',
      'err.generic': 'Something went wrong while reading the file.',
      'finale.copy': 'Copy my recap',
      'finale.copied': 'Copied ✓',
      'finale.replay': 'Replay',
      'finale.new': 'New export',
      'finale.privacy': 'Nothing left your computer. No request, no cookie, no account.',
    },
  };

  let lang = 'fr';
  const locale = () => (lang === 'fr' ? 'fr-CA' : 'en-CA');

  function t(key, vars) {
    const raw = (STR[lang] && STR[lang][key]) || (STR.fr && STR.fr[key]) || key;
    if (!vars) return raw;
    return raw.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
  }

  const nf = (min, max) => new Intl.NumberFormat(locale(), { minimumFractionDigits: min, maximumFractionDigits: max });
  const fmt = (n) => nf(0, 0).format(n);
  const fmt1 = (n) => nf(1, 1).format(n);
  const fixed2 = (n) => nf(2, 2).format(n || 0);
  const money = (n) =>
    new Intl.NumberFormat(locale(), {
      style: 'currency',
      currency: 'USD',
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(n || 0);

  const dateLong = (d) =>
    new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  const dateShort = (d) =>
    new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
  const monthLong = (year, month) =>
    new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric' }).format(new Date(year, month, 1));
  const monthShort = (month) =>
    new Intl.DateTimeFormat(locale(), { month: 'short' }).format(new Date(2024, month, 1));
  // 1er janvier 2024 = lundi
  const weekdayLong = (i) => new Intl.DateTimeFormat(locale(), { weekday: 'long' }).format(new Date(2024, 0, 1 + i));
  const weekdayShort = (i) =>
    new Intl.DateTimeFormat(locale(), { weekday: 'short' }).format(new Date(2024, 0, 1 + i));

  const hour = (h) => (lang === 'fr' ? h + ' h' : h + ':00');
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const quote = (txt) => (lang === 'fr' ? '« ' + txt + ' »' : '“' + txt + '”');
  const plural = (n, one, many) => (n === 1 ? one : many);

  function setLang(next) {
    lang = next === 'en' ? 'en' : 'fr';
    document.documentElement.lang = lang;
    return lang;
  }

  window.GWI18n = {
    t,
    setLang,
    getLang: () => lang,
    locale,
    fmt,
    fmt1,
    fixed2,
    money,
    dateLong,
    dateShort,
    monthLong,
    monthShort,
    weekdayLong,
    weekdayShort,
    hour,
    cap,
    quote,
    plural,
  };
})();
