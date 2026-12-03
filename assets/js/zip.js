/* ------------------------------------------------------------------
   zip.js — lecteur ZIP minimaliste, 100 % local.
   Gère les entrées "stored" (0) et "deflate" (8) via DecompressionStream.
   Aucune librairie, aucun réseau.
   ------------------------------------------------------------------ */
(function () {
  'use strict';

  const EOCD_SIG = 0x06054b50;
  const CD_SIG = 0x02014b50;

  function findEOCD(view, len) {
    // L'EOCD se trouve dans les 64 Ko finaux (commentaire max).
    const start = Math.max(0, len - 65557);
    for (let i = len - 22; i >= start; i--) {
      if (view.getUint32(i, true) === EOCD_SIG) return i;
    }
    return -1;
  }

  function decodeName(bytes, utf8) {
    if (utf8) return new TextDecoder('utf-8').decode(bytes);
    // Google Takeout écrit de l'UTF-8 sans toujours poser le bit 11.
    const utf = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    return utf.indexOf('\uFFFD') === -1 ? utf : new TextDecoder('cp437').decode(bytes);
  }

  async function inflate(bytes) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Ton navigateur ne sait pas décompresser un ZIP. Utilise Chrome, Edge, Firefox ou Safari récent.');
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  /**
   * Lit un ArrayBuffer ZIP et renvoie la liste des entrées.
   * Chaque entrée : { name, size, text() }
   */
  async function readZip(buffer, onProgress) {
    const view = new DataView(buffer);
    const eocd = findEOCD(view, buffer.byteLength);
    if (eocd < 0) throw new Error("Ce fichier n'est pas un ZIP lisible (en-tête introuvable).");

    const count = view.getUint16(eocd + 10, true);
    const cdOffset = view.getUint32(eocd + 16, true);
    if (count === 0xffff || cdOffset === 0xffffffff) {
      throw new Error('ZIP64 non pris en charge. Redécompresse le Takeout et dépose le fichier HTML directement.');
    }

    const entries = [];
    let p = cdOffset;
    for (let i = 0; i < count; i++) {
      if (view.getUint32(p, true) !== CD_SIG) break;
      const flags = view.getUint16(p + 8, true);
      const method = view.getUint16(p + 10, true);
      const compSize = view.getUint32(p + 20, true);
      const size = view.getUint32(p + 24, true);
      const nameLen = view.getUint16(p + 28, true);
      const extraLen = view.getUint16(p + 30, true);
      const commentLen = view.getUint16(p + 32, true);
      const localOffset = view.getUint32(p + 42, true);
      const name = decodeName(new Uint8Array(buffer, p + 46, nameLen), (flags & 0x800) !== 0);
      entries.push({ name, size, method, compSize, localOffset });
      p += 46 + nameLen + extraLen + commentLen;
    }

    const files = entries.filter((e) => !/\/$/.test(e.name));
    let done = 0;

    return files.map((entry) => ({
      name: entry.name,
      size: entry.size,
      async text() {
        const lh = entry.localOffset;
        if (view.getUint32(lh, true) !== 0x04034b50) throw new Error('En-tête local corrompu dans ' + entry.name);
        const nLen = view.getUint16(lh + 26, true);
        const xLen = view.getUint16(lh + 28, true);
        const start = lh + 30 + nLen + xLen;
        const raw = new Uint8Array(buffer, start, entry.compSize);
        let out;
        if (entry.method === 0) out = raw;
        else if (entry.method === 8) out = await inflate(raw);
        else throw new Error('Compression non gérée (' + entry.method + ') dans ' + entry.name);
        done++;
        if (onProgress) onProgress(done, files.length, entry.name);
        return new TextDecoder('utf-8').decode(out);
      },
    }));
  }

  window.GWZip = { readZip };
})();
