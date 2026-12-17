const STORES = ['US', 'PE'];
const TTL = 10 * 60 * 1000;     // caché de 10 minutos (evita el límite de peticiones de Apple)
const cache = new Map();

const norm = (s) =>
  (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

async function itunes(path, params, dbg) {
  const url = `https://itunes.apple.com/${path}?${new URLSearchParams(params)}`;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.t < TTL) return hit.data;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) {
      if (dbg) dbg.fails.push(r.status);
      return {};
    }
    const data = await r.json();
    if (cache.size > 300) cache.clear();
    cache.set(url, { t: Date.now(), data });
    return data;
  } catch (e) {
    if (dbg) dbg.fails.push(String((e && e.name) || e));
    return {};
  }
}

async function searchSongs(term, country, limit, dbg) {
  const d = await itunes('search', {
    term, media: 'music', entity: 'song', limit: String(limit), country,
  }, dbg);
  return d.results || [];
}

// Detecta si la búsqueda contiene el nombre de un artista (ej. "bad bunny")
async function findArtist(qWords, dbg) {
  const n = qWords.length;
  if (n < 2) return null;
  const qSet = new Set(qWords);
  const windows = new Set();
  const lens = n >= 3 ? [2, 1] : [2];
  for (const len of lens) {
    windows.add(qWords.slice(0, len).join(' '));
    windows.add(qWords.slice(n - len).join(' '));
  }
  const found = await Promise.all([...windows].map(async (w) => {
    const d = await itunes('search', {
      term: w, media: 'music', entity: 'musicArtist', limit: '1', country: 'US',
    }, dbg);
    return (d.results || [])[0];
  }));

  // nos quedamos con el artista de nombre más largo cuyas palabras estén todas en la búsqueda
  let best = null;
  for (const a of found) {
    if (!a || !a.artistId) continue;
    const aw = norm(a.artistName).split(' ').filter(Boolean);
    if (!aw.length || !aw.every((w) => qSet.has(w))) continue;
    if (!best || aw.length > best.words.length) {
      best = { id: a.artistId, name: a.artistName, words: aw };
    }
  }
  return best;
}

module.exports = async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 100);
  if (q.length < 2) return res.status(400).json({ error: 'Falta q' });

  const dbg = { fails: [] };
  const qWords = norm(q).split(' ').filter(Boolean);

  // búsqueda normal y detección de artista, en paralelo
  const [first, artist] = await Promise.all([
    Promise.all(STORES.map((c) => searchSongs(q, c, 50, dbg))).then((l) => l.flat()),
    findArtist(qWords, dbg),
  ]);

  // rescate: canciones del artista + búsqueda solo por título
  const jobs = [];
  let titleTerm = null;
  if (artist) {
    jobs.push(
      itunes('lookup', { id: String(artist.id), entity: 'song', limit: '200', country: 'US' }, dbg)
        .then((d) => (d.results || []).filter((x) => x.kind === 'song'))
    );
    const aw = new Set(artist.words);
    const rest = qWords.filter((w) => !aw.has(w));
    if (rest.length) titleTerm = rest.join(' ');
  } else if (qWords.length >= 3) {
    titleTerm = qWords.slice(0, -2).join(' ');
  }
  if (titleTerm) jobs.push(searchSongs(titleTerm, 'US', 200, dbg));
  const extra = (await Promise.all(jobs)).flat();

  // unir, solo con preview, sin repetidos por trackId y con los campos que usa la app
  const seen = new Set();
  const results = [...first, ...extra]
    .filter((s) => s.previewUrl && !seen.has(s.trackId) && seen.add(s.trackId))
    .map((s) => ({
      trackId: s.trackId, trackName: s.trackName, artistName: s.artistName,
      collectionName: s.collectionName, previewUrl: s.previewUrl,
      artworkUrl60: s.artworkUrl60, artworkUrl100: s.artworkUrl100,
    }));

  const body = { results };
  if (req.query.debug) {
    body.debug = {
      artist: artist ? { id: artist.id, name: artist.name } : null,
      titleTerm,
      fromSearch: first.length,
      fromExtra: extra.length,
      fails: dbg.fails,
    };
  }

  // si Apple falló en algo, no cacheamos la respuesta incompleta
  res.setHeader(
    'Cache-Control',
    dbg.fails.length ? 'no-store' : 's-maxage=3600, stale-while-revalidate=86400'
  );
  res.status(200).json(body);
};