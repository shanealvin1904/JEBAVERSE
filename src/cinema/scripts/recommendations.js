const discoveryCache = new Map(),
  genreNames = {
    28: 'Action',
    12: 'Adventure',
    16: 'Animation',
    14: 'Fantasy',
    35: 'Comedy',
    18: 'Drama',
    27: 'Horror',
    878: 'Sci-Fi',
    53: 'Thriller',
    10749: 'Romance',
    9648: 'Mystery',
  };
let discoveryGeneration = 0,
  lastSelected = null,
  discoveryLastRender = 0;
function discoverySeed() {
  if (lastSelected && films[lastSelected.id]?.tmdb === lastSelected.tmdb)
    return { film: films[lastSelected.id], why: 'Because you explored' };
  const liked = [...state.diary]
    .reverse()
    .find((e) => Number(e.rating) >= 3.5 && films[e.film]?.tmdb);
  if (liked) return { film: films[liked.film], why: 'Because you rated highly' };
  const saved = [...state.watch].reverse().find((id) => films[id]?.tmdb);
  if (saved !== undefined) return { film: films[saved], why: 'From your watchlist' };
  const recent = state.recentSelections?.find((id) => films.some((f) => f?.tmdb === id));
  if (recent) return { film: films.find((f) => f?.tmdb === recent), why: 'Because you explored' };
  return null;
}
async function discoveryFetch(query) {
  const hit = discoveryCache.get(query);
  if (hit && Date.now() - hit.time < 600000) return hit.promise;
  const promise = api('discovery?' + query).catch((e) => {
    discoveryCache.delete(query);
    throw e;
  });
  discoveryCache.set(query, { time: Date.now(), promise });
  return promise;
}
function discoveryCard(f) {
  return `<div class="discovery-card">${card(f)}<button class="hide-pick" onclick="hidePick(${f.tmdb})" aria-label="Not interested in ${esc(f.title)}">Not for me</button></div>`;
}
function hidePick(id) {
  state.hiddenRecommendations = [...new Set([...(state.hiddenRecommendations || []), id])];
  save();
  render();
  toast('Hidden from recommendations');
}
function resetTaste() {
  state.hiddenRecommendations = [];
  state.recentSelections = [];
  lastSelected = null;
  save();
  render();
  toast('Browsing signals and hidden picks reset. Ratings and watchlist retained.');
}
async function populateDiscovery(host, token, { limit = 12 } = {}) {
  const seed = discoverySeed(),
    genre = state.discoveryGenre || '',
    moodGenres = {
      'Mind-bending': '878',
      'After dark': '53',
      'Comfort zone': '35',
      'Epic worlds': '12',
      Adrenaline: '28',
    },
    chosen = moodGenres[mood] || genre;
  const character = window.jebaActiveCharacter;
  const characterGenre = character?.preferredGenres?.[0];
  const rows = [
    ...(character && characterGenre
      ? [
          {
            title: character.discoveryLabel,
            note: 'A shelf inspired by your ' + character.name + ' character path',
            q: 'kind=genre&genre=' + characterGenre,
          },
        ]
      : []),
    {
      title: seed ? `${seed.why} ${seed.film.title}` : 'A few films to start with',
      note: seed ? 'Films connected to this selection' : 'Popular films to get you started',
      q: seed ? 'kind=similar&seed=' + seed.film.tmdb : 'kind=trending',
    },
    ...(chosen
      ? [
          {
            title: 'Your ' + (genreNames[chosen] || 'mood') + ' films',
            note:
              mood !== 'All films' ? 'Based on your mood selection' : 'Based on your genre choice',
            q: 'kind=genre&genre=' + chosen,
          },
        ]
      : []),
    {
      title: 'Trending this week',
      note: 'What movie fans are exploring on TMDB',
      q: 'kind=trending',
    },
    {
      title: 'Now playing',
      note: 'Current theatrical releases · availability varies by region',
      q: 'kind=now',
    },
    {
      title: 'A little less obvious',
      note: 'Highly rated films with 250–3,000 TMDB votes',
      q: 'kind=gems',
    },
  ];
  host.innerHTML = `<section class="taste-panel"><div><div class="eyebrow">Recommendations</div><h2>What are you in the mood for?</h2><p>These picks change as you rate films and add to your watchlist.</p></div><div><label for="tasteGenre">Explore a genre</label><select id="tasteGenre"><option value="">All genres</option>${Object.entries(
    genreNames,
  )
    .map(([id, name]) => `<option value="${id}" ${genre === id ? 'selected' : ''}>${name}</option>`)
    .join(
      '',
    )}</select><button onclick="refreshDiscovery()">↻ Refresh picks</button><button onclick="resetTaste()">Reset browsing signals</button></div></section>${rows.map((r, i) => `<section class="discovery-row"><div class="heading"><h2>${esc(r.title)}</h2></div><p class="row-reason">${esc(r.note)}</p><div id="recommendation-${token}-${i}" class="rec-loading">Finding films for this shelf…</div></section>`).join('')}`;
  host.querySelector('#tasteGenre').onchange = (e) => {
    state.discoveryGenre = e.target.value;
    save();
    render();
  };
  const excluded = new Set([
    ...(state.hiddenRecommendations || []),
    ...state.diary.map((e) => films[e.film]?.tmdb),
    ...state.watch.map((id) => films[id]?.tmdb),
  ]);
  if (seed) excluded.add(seed.film.tmdb);
  const results = await Promise.allSettled(rows.map((r) => discoveryFetch(r.q)));
  if (token !== discoveryGeneration || !host.isConnected) return;
  const used = new Set();
  results.forEach((result, i) => {
    const el = document.getElementById(`recommendation-${token}-${i}`);
    if (!el) return;
    if (result.status === 'rejected') {
      el.className = 'empty';
      el.innerHTML =
        'This shelf could not refresh. Your curated collection is still available below. <button onclick="refreshDiscovery()">Try again</button>';
      return;
    }
    let candidates = result.value.results.filter((m) => m.poster_path && !excluded.has(m.id));
    let fresh = candidates.filter((m) => !used.has(m.id));
    if (!fresh.length) fresh = candidates;
    fresh = fresh.slice(0, limit);
    fresh.forEach((m) => used.add(m.id));
    el.className = 'grid';
    el.innerHTML = fresh.length
      ? fresh
          .map((m) => {
            const f = addMovie(m);
            f.genre = genreNames[m.genre_ids?.[0]] || f.genre;
            return discoveryCard(f);
          })
          .join('')
      : '<p class="row-reason">You’ve already watched, saved or hidden these picks. Try another genre or reset browsing signals.</p>';
  });
}
function refreshDiscovery() {
  discoveryCache.clear();
  render();
}
const beforeDiscoveryRender = render;
render = function () {
  beforeDiscoveryRender();
  const generation = ++discoveryGeneration;
  if (page() !== 'discover' || document.querySelector('#search').value.trim()) return;
  discoveryLastRender = Date.now();
  const host = document.createElement('div');
  host.id = 'discoveryShelves';
  const moods = main.querySelector('.moods');
  if (moods) moods.after(host);
  else main.append(host);
  populateDiscovery(host, generation);
};
const beforeDiscoveryDetail = detail;
detail = async function (id) {
  const f = films[id];
  if (f?.tmdb) {
    lastSelected = { id, tmdb: f.tmdb };
    state.recentSelections = [
      f.tmdb,
      ...(state.recentSelections || []).filter((x) => x !== f.tmdb),
    ].slice(0, 10);
    save();
  }
  return beforeDiscoveryDetail(id);
};
dialog.addEventListener('close', () => {
  if (page() === 'discover' && !document.querySelector('#search').value) render();
});
// Refresh current releases on return to the tab, with a ten-minute request cache.
document.addEventListener('visibilitychange', () => {
  if (
    !document.hidden &&
    Date.now() - discoveryLastRender >= 600000 &&
    page() === 'discover' &&
    !dialog.open &&
    !document.querySelector('#search').value
  )
    render();
});
render();
