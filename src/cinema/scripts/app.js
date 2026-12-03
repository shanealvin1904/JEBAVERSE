const films = [
  [
    'Blade Runner 2049',
    2017,
    164,
    'Denis Villeneuve',
    'Sci-Fi',
    'Mind-bending',
    'gajva2L0rPYkEWjzgFlBXCAVBE5.jpg',
    'A new blade runner uncovers a secret that sends him searching for a former officer who has been missing for thirty years.',
  ],
  [
    'Dune: Part Two',
    2024,
    167,
    'Denis Villeneuve',
    'Sci-Fi',
    'Epic worlds',
    '1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg',
    'Paul Atreides joins the Fremen while facing a choice between love and the fate of the universe.',
  ],
  [
    'Interstellar',
    2014,
    169,
    'Christopher Nolan',
    'Sci-Fi',
    'Mind-bending',
    'gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
    'Explorers travel beyond this galaxy to discover whether humanity has a future among the stars.',
  ],
  [
    'Everything Everywhere All at Once',
    2022,
    140,
    'Daniel Kwan & Daniel Scheinert',
    'Adventure',
    'Mind-bending',
    'w3LxiVYdWWRvEVdn5RYq6jIqkb1.jpg',
    'An exhausted laundromat owner becomes the unlikely center of a multiverse adventure.',
  ],
  [
    'The Batman',
    2022,
    177,
    'Matt Reeves',
    'Thriller',
    'After dark',
    '74xTEgt7R36Fpooo50r9T25onhq.jpg',
    'A masked detective follows a trail of cryptic clues into Gotham’s deepest corruption.',
  ],
  [
    'Spider-Man: Across the Spider-Verse',
    2023,
    140,
    'Joaquim Dos Santos & team',
    'Animation',
    'Epic worlds',
    '8Vt6mWEReuy4Of61Lnj5Xj704m8.jpg',
    'Miles Morales crosses the multiverse and discovers that being a hero means choosing his own path.',
  ],
  [
    'Spirited Away',
    2001,
    125,
    'Hayao Miyazaki',
    'Animation',
    'Comfort zone',
    '39wmItIWsg5sZMyRUHLkWBcuVCM.jpg',
    'A young girl enters a world of spirits and must find courage to rescue her parents.',
  ],
  [
    'Parasite',
    2019,
    132,
    'Bong Joon-ho',
    'Thriller',
    'After dark',
    '7IiTTgloJzvGI1TAYymCfbfl3vT.jpg',
    'Two families become entangled in a sharp, unpredictable story of class and survival.',
  ],
  [
    'The Grand Budapest Hotel',
    2014,
    100,
    'Wes Anderson',
    'Comedy',
    'Comfort zone',
    'eWdyYQreja6JGCzqHWXpWHDrrPo.jpg',
    'A concierge and his protégé become caught up in an inheritance dispute and a changing Europe.',
  ],
  [
    'Whiplash',
    2014,
    107,
    'Damien Chazelle',
    'Drama',
    'Adrenaline',
    '7fn624j5lj3xTme2SgiLCeuedmO.jpg',
    'An ambitious jazz drummer is pushed to his limits by a demanding instructor.',
  ],
  [
    'Arrival',
    2016,
    116,
    'Denis Villeneuve',
    'Sci-Fi',
    'Mind-bending',
    'x2FJsf1ElAgr63Y3PNPtJrcmpoe.jpg',
    'A linguist seeks to understand visitors from another world, reshaping her understanding of time.',
  ],
  [
    'Mad Max: Fury Road',
    2015,
    120,
    'George Miller',
    'Action',
    'Adrenaline',
    '8tZYtuWezp8JbcsvHYO0O46tFbo.jpg',
    'Fugitives race through a desert wasteland in search of freedom.',
  ],
].map((f, id) => ({
  id,
  title: f[0],
  year: f[1],
  minutes: f[2],
  director: f[3],
  genre: f[4],
  mood: f[5],
  image: 'https://image.tmdb.org/t/p/w500/' + f[6],
  synopsis: f[7],
}));
let state = JebaCollection.normalizeCollection(null);
try {
  state = JebaCollection.normalizeCollection(JSON.parse(localStorage.getItem('jebaverse-v2')));
} catch {}
let mood = 'All films';
const main = document.querySelector('#main'),
  dialog = document.querySelector('#detail');
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
let timer;
function toast(s) {
  const t = document.querySelector('#toast');
  t.textContent = s;
  t.style.display = 'block';
  clearTimeout(timer);
  timer = setTimeout(() => (t.style.display = 'none'), 3000);
}
function save() {
  try {
    localStorage.setItem('jebaverse-v2', JSON.stringify(state));
    return true;
  } catch {
    toast('Storage unavailable. Export your data to keep a copy.');
    return false;
  }
}
function page() {
  return location.hash.slice(1) || 'discover';
}
const navs = [
  ['discover', '◈', 'Discover'],
  ['watchlist', '＋', 'Watchlist'],
  ['diary', '▤', 'Film diary'],
  ['lists', '▦', 'Your lists'],
  ['stats', '◷', 'Your stats'],
];
function card(f) {
  return `<article class="card"><button class="poster" onclick="detail(${f.id})" aria-label="Open ${esc(f.title)}"><img src="${esc(JebaCollection.safeFilmImage(f.image))}" alt="${esc(f.title)} poster" loading="lazy" onerror="this.style.display='none'"><span class="badge">${state.watch.includes(f.id) ? '✓ SAVED' : esc(f.genre.toUpperCase())}</span></button><h3>${esc(f.title)}</h3><p>${f.year}<span>${f.minutes} min</span></p></article>`;
}
function grid(fs) {
  return fs.length
    ? `<div class="grid">${fs.map(card).join('')}</div>`
    : '<div class="empty">Nothing here yet.<br>Discover a film and make it part of your universe.</div>';
}
function heading(t, s = '') {
  return `<div class="heading"><h2>${t}</h2><small>${s}</small></div>`;
}
function render() {
  document.querySelector('#nav').innerHTML = navs
    .map(
      ([id, i, t]) =>
        `<a href="#${id}" class="${page() === id ? 'active' : ''}"><span>${i}</span>${t}</a>`,
    )
    .join('');
  let q = document.querySelector('#search').value.trim().toLowerCase();
  if (q) {
    main.innerHTML =
      heading('Search the universe', `${films.length} CURATED FILMS`) +
      grid(
        films.filter((f) => (f.title + ' ' + f.director + ' ' + f.genre).toLowerCase().includes(q)),
      );
    return;
  }
  if (page() === 'discover') {
    main.innerHTML = `<div class="hero"><div class="hero-content"><div class="eyebrow">THE SPOTLIGHT / 001</div><h1>Some stories<br>stay <span>electric.</span></h1><div class="meta">BLADE RUNNER 2049 · 2017 · 164 MIN</div><p>Lose yourself in a world worth remembering.<br>Find your next obsession. Make every frame count.</p><div class="actions"><button class="primary" onclick="detail(0)">Explore the film ↗</button><button onclick="watch(0)">${state.watch.includes(0) ? '✓ In watchlist' : '＋ Watchlist'}</button></div></div><div class="hero-number">01 ━━  JEBAVERSE SELECT</div></div>${heading('Pick a mood', 'DISCOVER BY MOOD')}<div class="moods">${['All films', 'Mind-bending', 'After dark', 'Comfort zone', 'Epic worlds', 'Adrenaline'].map((m, i) => `<button class="${mood === m ? 'active' : ''}" onclick="setMood('${m}')">${['✧', '◎', '☾', '☁', '◈', 'ϟ'][i]} &nbsp;${m}</button>`).join('')}</div>${heading(mood === 'All films' ? 'Worth a watch' : mood, 'From our film shelf')}${grid(films.filter((f) => mood === 'All films' || f.mood === mood).slice(0, mood === 'All films' ? 6 : 12))}<div class="bottom"><section class="feature"><div class="eyebrow">Can’t decide?</div><h3>Leave tonight to chance.</h3><p>A pick from your watchlist. Or a new discovery.<br>We’ll pick one for you.</p><button onclick="shuffle()">ϟ Pick a film for me ↗</button></section><section class="feature pink"><div class="eyebrow">Make a list</div><h3>Films that belong together.</h3><p>Weekend rewatches, favorite endings, films for a rainy day.<br>Make a list for whatever comes to mind.</p><button onclick="location.hash='lists'">Create a collection ↗</button></section></div>${heading('More to explore', 'KEEP EXPLORING')}${grid(films.slice(6, 12))}`;
  } else if (page() === 'watchlist')
    main.innerHTML = `<div class="eyebrow">THE NEXT GREAT WATCH</div>${heading('Your watchlist', state.watch.length + ' FILMS')}<div class="moods"><button onclick="shuffle()">ϟ Choose for me</button><button onclick="state.watch.sort((a,b)=>(films[a]?.minutes||0)-(films[b]?.minutes||0));save();render()">Sort by shortest</button></div>${grid(state.watch.map((id) => films[id]).filter(Boolean))}`;
  else if (page() === 'diary') {
    main.innerHTML =
      `<div class="eyebrow">REMEMBER THE FEELING</div>` +
      heading('Your film diary', state.diary.length + ' ENTRIES');
    if (state.diary.length) {
      const entries = document.createElement('div');
      entries.className = 'diary-entries';
      for (const entry of state.diary.slice().reverse()) entries.append(renderDiaryEntry(entry));
      main.append(entries);
    } else
      main.insertAdjacentHTML(
        'beforeend',
        '<div class="empty">Your story starts with one film.<br><button onclick="openLog()">＋ Log your first watch</button></div>',
      );
  } else if (page() === 'lists')
    main.innerHTML =
      `<div class="eyebrow">CURATED BY YOU</div>${heading('Your collections')}<button class="primary" onclick="newList()">＋ Create a collection</button>` +
      (state.lists.length
        ? state.lists
            .map(
              (l, i) =>
                `<article class="listcard"><h3>${esc(l.name)}</h3><p>${l.films.length} films</p>${grid(l.films.map((id) => films[id]).filter(Boolean))}<div class="actions"><button onclick="editList(${i})">Edit collection</button><button onclick="removeList(${i})">Delete</button></div></article>`,
            )
            .join('')
        : '<div class="empty" style="margin-top:25px">Make a list for every version of you.<br>Start with a name, then choose your films.</div>');
  else {
    let unique = [...new Set(state.diary.map((e) => e.film))],
      mins = state.diary.reduce((a, e) => a + (films[e.film]?.minutes || 0), 0),
      avg = state.diary.length
        ? (state.diary.reduce((a, e) => a + Number(e.rating), 0) / state.diary.length).toFixed(1)
        : '—';
    main.innerHTML = `<div class="eyebrow">From your diary</div>${heading('Your watching habits')}<div class="statrow"><div class="stat"><strong>${unique.length}</strong><span>Unique films watched</span></div><div class="stat"><strong>${(mins / 60).toFixed(1)}</strong><span>Hours watched</span></div><div class="stat"><strong>${avg}</strong><span>Your average rating / 5</span></div></div>${heading('Your genre spectrum')}${[
      'Sci-Fi',
      'Thriller',
      'Animation',
      'Adventure',
      'Drama',
      'Comedy',
      'Action',
    ]
      .map((g) => {
        let n = state.diary.filter((e) => films[e.film]?.genre === g).length;
        return `<div style="display:grid;grid-template-columns:100px 1fr 30px;gap:20px;margin:20px 0;align-items:center"><span>${g}</span><progress value="${n}" max="${Math.max(state.diary.length, 1)}" style="width:100%;accent-color:var(--cyan)"></progress>${n}</div>`;
      })
      .join(
        '',
      )}<p style="color:var(--muted)">Statistics update with every diary entry, including rewatches.</p>`;
  }
}
function setMood(m) {
  mood = m;
  render();
}
function watch(id) {
  if (state.watch.includes(id)) {
    state.watch = state.watch.filter((x) => x !== id);
    toast('Removed from watchlist');
  } else {
    state.watch.push(id);
    toast('Added to watchlist');
  }
  save();
  render();
  if (dialog.open && dialog.dataset.film == id) detail(id);
}
function show(html) {
  dialog.innerHTML =
    '<button class="close" onclick="dialog.close()" aria-label="Close dialog">✕</button>' + html;
  if (!dialog.open) dialog.showModal();
}
function detail(id) {
  let f = films[id];
  dialog.dataset.film = id;
  show(
    `<div class="eyebrow">${esc(f.genre.toUpperCase())} / ${f.year}</div><h2>${esc(f.title)}</h2><div class="meta">${f.minutes} MIN · ${esc(f.director)}</div><p>${esc(f.synopsis)}</p><div class="actions"><button class="primary" onclick="openLog(${id})">＋ Log this film</button><button onclick="watch(${id})">${state.watch.includes(id) ? '✓ Saved — remove' : '＋ Watchlist'}</button></div><p>In the mood for something ${esc(f.mood.toLowerCase())}? Explore this frequency.</p><button onclick="dialog.close();mood=${esc(JSON.stringify(f.mood))};location.hash='discover';render()">Explore similar films ↗</button>`,
  );
}
function openLog(id = 0) {
  delete dialog.dataset.film;
  show(
    `<div class="eyebrow">SAVE THE MEMORY</div><h2>Log a film</h2><form id="logform"><label for="film">Film</label><select id="film">${films.map((f) => `<option value="${f.id}" ${f.id === id ? 'selected' : ''}>${esc(f.title)}</option>`).join('')}</select><label for="date">Date watched</label><input id="date" type="date" required value="${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}"><label for="rating">Your rating</label><select id="rating">${Array.from(
      { length: 10 },
      (_, i) => (i + 1) / 2,
    )
      .map((n) => `<option value="${n}" ${n === 4 ? 'selected' : ''}>${n} / 5 stars</option>`)
      .join(
        '',
      )}</select><label for="review">Your review</label><textarea id="review" maxlength="5000" placeholder="What stayed with you?"></textarea><label><input type="checkbox" id="rewatch" style="width:auto"> This is a rewatch</label><label><input type="checkbox" id="spoiler" style="width:auto"> Contains spoilers</label><button class="primary" type="submit">Save to diary</button></form>`,
  );
  document.querySelector('#logform').onsubmit = (e) => {
    e.preventDefault();
    const film = Number(document.querySelector('#film').value);
    state.diary.push({
      id: crypto.randomUUID(),
      film,
      date: document.querySelector('#date').value,
      rating: Number(document.querySelector('#rating').value),
      review: document.querySelector('#review').value,
      rewatch: document.querySelector('#rewatch').checked,
      spoiler: document.querySelector('#spoiler').checked,
    });
    state.watch = state.watch.filter((x) => x !== film);
    const ok = save();
    dialog.close();
    location.hash = page() === 'journey' ? 'journey' : 'diary';
    render();
    if (ok) toast('Diary entry added. Saving to your account…');
  };
}

/** Private diary fields are text nodes, never HTML or executable event-handler strings. */
function renderDiaryEntry(entry) {
  const film = films[entry.film] || { title: 'Unavailable film', image: '' };
  const article = document.createElement('article');
  article.className = 'entry';
  const image = document.createElement('img');
  const imageURL = JebaCollection.safeFilmImage(film.image);
  if (imageURL) image.src = imageURL;
  image.alt = String(film.title || 'Unavailable film');
  image.loading = 'lazy';
  const content = document.createElement('div'),
    metadata = document.createElement('small'),
    title = document.createElement('h3'),
    review = document.createElement('p'),
    remove = document.createElement('button');
  const rating = Number(entry.rating);
  metadata.textContent =
    String(entry.date || '') +
    ' · ' +
    (Number.isFinite(rating) && rating >= 0 && rating <= 5 ? rating : '—') +
    '/5 ★ ' +
    (entry.rewatch ? '· REWATCH' : '');
  title.textContent = String(film.title || 'Unavailable film');
  review.textContent = String(entry.review || '');
  remove.textContent = 'Delete entry';
  remove.addEventListener('click', () => deleteEntry(entry.id));
  content.append(metadata, title);
  if (entry.spoiler) {
    const details = document.createElement('details'),
      summary = document.createElement('summary');
    summary.textContent = 'Reveal spoiler review';
    details.append(summary, review);
    content.append(details);
  } else content.append(review);
  content.append(remove);
  article.append(image, content);
  return article;
}
function deleteEntry(id) {
  state.diary = state.diary.filter((e) => e.id !== id);
  save();
  render();
  toast('Entry deleted');
}
function shuffle() {
  const available = state.watch.filter((id) => films[id]);
  const pool = available.length ? available : films.filter(Boolean).map((f) => f.id);
  if (!pool.length) {
    toast('No films are available yet. Try searching for a film.');
    return;
  }
  detail(pool[Math.floor(Math.random() * pool.length)]);
}
function newList() {
  editList(-1);
}
function editList(i) {
  delete dialog.dataset.film;
  let l = state.lists[i] || { name: '', films: [] };
  show(
    `<h2>${i < 0 ? 'Create' : 'Edit'} collection</h2><form id="listform"><label for="listname">Collection name</label><input id="listname" required maxlength="80" value="${esc(l.name)}" placeholder="Films I keep coming back to"><label>Select your films</label>${films.map((f) => `<label><input name="pick" type="checkbox" value="${f.id}" style="width:auto" ${l.films.includes(f.id) ? 'checked' : ''}> ${esc(f.title)}</label>`).join('')}<button class="primary">Save collection</button></form>`,
  );
  document.querySelector('#listform').onsubmit = (e) => {
    e.preventDefault();
    let name = document.querySelector('#listname').value.trim();
    if (!name) return;
    let list = {
      id: l.id || crypto.randomUUID(),
      name,
      films: [...document.querySelectorAll('[name=pick]:checked')].map((e) => Number(e.value)),
    };
    if (i < 0) state.lists.push(list);
    else state.lists[i] = list;
    save();
    dialog.close();
    render();
    toast('Collection updated. Saving to your account…');
  };
}
function removeList(i) {
  state.lists.splice(i, 1);
  save();
  render();
}
document.querySelector('#search').oninput = render;
document.querySelector('#log').onclick = () => openLog();
window.onhashchange = () => {
  document.querySelector('#search').value = '';
  render();
};
document.querySelector('#export').onclick = () => {
  let url = URL.createObjectURL(
    new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }),
  );
  let a = document.createElement('a');
  a.href = url;
  a.download = 'jebaverse-collection.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Your collection exported');
};
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) {
    let r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dialog.close();
  }
});
render();
