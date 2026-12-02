let castPageVersion = 0,
  watchRegionList = null;
const castPreviousShow = show;
show = function (html) {
  castPageVersion++;
  castPreviousShow(html);
};
dialog.addEventListener('close', () => castPageVersion++);
function tmdbImage(path, size = 'w185') {
  return typeof path === 'string' && /^\/[\w.-]+$/.test(path)
    ? 'https://image.tmdb.org/t/p/' + size + path
    : '';
}
function safeWatchLink(link) {
  try {
    const url = new URL(link);
    return url.protocol === 'https:' &&
      ['www.themoviedb.org', 'themoviedb.org'].includes(url.hostname)
      ? url.href
      : null;
  } catch {
    return null;
  }
}
const castPreviousDetail = detail;
detail = async function (id) {
  await castPreviousDetail(id);
  if (!dialog.open || !dialog.classList.contains('dossier') || currentDossier?.film.id !== id)
    return;
  const cast = (currentDossier.movie.credits?.cast || []).filter((p) => Number.isInteger(p.id));
  dialog.querySelector('.castline')?.remove();
  const section = document.createElement('section');
  section.className = 'cast-section';
  section.innerHTML = `<div class="heading"><h3>The people behind the frame</h3><small>SELECT A CAST MEMBER</small></div><div class="cast-grid">${
    cast
      .slice(0, 18)
      .map(
        (p) =>
          `<button class="cast-card" onclick="openPerson(${p.id},${id})">${tmdbImage(p.profile_path) ? `<img src="${tmdbImage(p.profile_path)}" alt="${esc(p.name)}" loading="lazy">` : '<span class="portrait-empty">◉</span>'}<strong>${esc(p.name)}</strong><small>${esc(p.character || 'Cast member')}</small></button>`,
      )
      .join('') || '<p>Cast information is not available yet.</p>'
  }</div>${cast.length > 18 ? `<button onclick="showAllCast(${id})">View all ${cast.length} cast members ↗</button>` : ''}`;
  dialog.append(section);
  const watch = document.createElement('section');
  watch.className = 'watch-section';
  watch.innerHTML =
    '<div class="heading"><h3>Where to watch</h3></div><div class="watch-content"><p role="status">Checking streaming availability…</p></div>';
  section.before(watch);
  loadProviders(
    id,
    currentDossier.film.tmdb,
    watch.querySelector('.watch-content'),
    castPageVersion,
  );
};
function showAllCast(id) {
  const cast = currentDossier.movie.credits?.cast || [];
  show(
    `<button onclick="detail(${id})">← Back to film</button><h2>Cast of ${esc(films[id].title)}</h2><div class="cast-grid">${cast
      .filter((p) => Number.isInteger(p.id))
      .map(
        (p) =>
          `<button class="cast-card" onclick="openPerson(${p.id},${id})">${tmdbImage(p.profile_path) ? `<img src="${tmdbImage(p.profile_path)}" alt="${esc(p.name)}" loading="lazy">` : '<span class="portrait-empty">◉</span>'}<strong>${esc(p.name)}</strong><small>${esc(p.character || '')}</small></button>`,
      )
      .join('')}</div>`,
  );
  dialog.classList.add('dossier');
}
async function openPerson(id, returnFilm) {
  show('<p class="loading">Opening cast profile…</p>');
  const version = castPageVersion;
  try {
    const p = await api('person/' + id);
    if (!dialog.open || version !== castPageVersion) return;
    const seen = new Set();
    const credits = (p.movie_credits?.cast || [])
      .filter((m) => !m.adult && m.poster_path && !seen.has(m.id) && seen.add(m.id))
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
      .slice(0, 18);
    show(
      `<button onclick="detail(${returnFilm})">← Back to ${esc(films[returnFilm].title)}</button><div class="person-header">${tmdbImage(p.profile_path, 'w342') ? `<img src="${tmdbImage(p.profile_path, 'w342')}" alt="${esc(p.name)}">` : ''}<div><div class="eyebrow">${esc(p.known_for_department || 'FILM CREATIVE')}</div><h2>${esc(p.name)}</h2>${p.birthday ? `<p>Born ${esc(p.birthday)}${p.place_of_birth ? ' · ' + esc(p.place_of_birth) : ''}</p>` : ''}${p.deathday ? `<p>Died ${esc(p.deathday)}</p>` : ''}</div></div><div class="person-bio">${esc(p.biography || 'A biography is not available yet.')}</div><div class="heading"><h3>Explore their films</h3><small>POPULAR CREDITS</small></div>${grid(credits.map(addMovie))}`,
    );
    dialog.classList.add('dossier');
  } catch (e) {
    if (version !== castPageVersion) return;
    show(
      `<h2>Profile unavailable</h2><p>${esc(e.message)}</p><button onclick="openPerson(${id},${returnFilm})">Try again</button><button onclick="detail(${returnFilm})">Back to film</button>`,
    );
  }
}

function officialOTTService(name) {
  const n = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (n.includes('netflix')) return 'https://www.netflix.com/';
  if (n.includes('amazon') || n.includes('primevideo')) return 'https://www.primevideo.com/';
  if (n.includes('hotstar') || n.includes('jiocinema')) return 'https://www.hotstar.com/in';
  if (n.includes('sonyliv')) return 'https://www.sonyliv.com/';
  if (n.includes('zee5')) return 'https://www.zee5.com/';
  return null;
}
async function loadProviders(
  id,
  tmdb,
  host,
  version,
  isCurrent = () => dialog.open && version === castPageVersion,
) {
  try {
    const [data, regions] = await Promise.all([
      api('providers/' + tmdb),
      watchRegionList
        ? Promise.resolve(watchRegionList)
        : api('watch-regions').then((d) => (watchRegionList = d.results)),
    ]);
    if (!isCurrent() || !host.isConnected) return;
    const list = (regions || [])
      .filter((r) => /^[A-Z]{2}$/.test(r.iso_3166_1))
      .sort((a, b) => a.english_name.localeCompare(b.english_name));
    let region = state.watchRegion || 'IN';
    if (!list.some((r) => r.iso_3166_1 === region)) region = list[0]?.iso_3166_1 || 'IN';
    host.innerHTML =
      '<label for="watchCountry">Where are you watching?</label><select id="watchCountry">' +
      list
        .map(
          (r) =>
            '<option value="' +
            r.iso_3166_1 +
            '" ' +
            (r.iso_3166_1 === region ? 'selected' : '') +
            '>' +
            esc(r.english_name) +
            '</option>',
        )
        .join('') +
      '</select><div id="providerGroups"></div><p class="provider-note">Availability by <a href="https://www.justwatch.com/" target="_blank" rel="noopener noreferrer">JustWatch</a> via TMDB. Movie offers opens the film’s streaming page; service links open the OTT service. Availability and prices can change.</p>';
    const draw = () => {
      const country = host.querySelector('#watchCountry').value,
        info = data.results?.[country],
        groups = [
          ['flatrate', 'Stream with a subscription'],
          ['free', 'Watch free'],
          ['ads', 'Watch with ads'],
          ['rent', 'Rent the film'],
          ['buy', 'Buy the film'],
        ],
        present = groups.filter(([key]) => info?.[key]?.length),
        link = safeWatchLink(info?.link);
      host.querySelector('#providerGroups').innerHTML = present.length
        ? present
            .map(
              ([key, label]) =>
                '<section class="ott-group"><h4>' +
                label +
                '</h4><div class="ott-providers">' +
                info[key]
                  .map((p) => {
                    const service = officialOTTService(p.provider_name);
                    return (
                      '<article class="ott-provider">' +
                      (tmdbImage(p.logo_path, 'w92')
                        ? '<img src="' + tmdbImage(p.logo_path, 'w92') + '" alt="" loading="lazy">'
                        : '<span class="ott-initial" aria-hidden="true">' +
                          esc(String(p.provider_name || 'OTT').slice(0, 1)) +
                          '</span>') +
                      '<div><strong>' +
                      esc(p.provider_name) +
                      '</strong><div class="ott-provider-links">' +
                      (link
                        ? '<a href="' +
                          esc(link) +
                          '" target="_blank" rel="noopener noreferrer" aria-label="See ' +
                          esc(films[id]?.title || 'this film') +
                          ' streaming offers for ' +
                          esc(p.provider_name) +
                          '">Movie offers ↗</a>'
                        : '') +
                      (service
                        ? '<a href="' +
                          service +
                          '" target="_blank" rel="noopener noreferrer" aria-label="Open ' +
                          esc(p.provider_name) +
                          '">Open service ↗</a>'
                        : '') +
                      '</div></div></article>'
                    );
                  })
                  .join('') +
                '</div></section>',
            )
            .join('') +
          (link
            ? '<a class="provider-open ott-main-link" href="' +
              esc(link) +
              '" target="_blank" rel="noopener noreferrer">All streaming links for this film ↗</a>'
            : '')
        : '<div class="empty ott-empty"><p>No streaming, rental or purchase listings were returned for ' +
          esc(list.find((r) => r.iso_3166_1 === country)?.english_name || country) +
          '.</p><p>Try another country or check your preferred OTT service.</p></div>';
    };
    host.querySelector('#watchCountry').onchange = (e) => {
      state.watchRegion = e.target.value;
      save();
      draw();
    };
    draw();
  } catch (error) {
    if (!host.isConnected || !isCurrent()) return;
    host.innerHTML =
      '<p>' +
      esc(error.message) +
      '</p><button class="retry-providers">Retry streaming links</button>';
    host.querySelector('button').onclick = () => {
      host.innerHTML = '<p>Checking availability…</p>';
      loadProviders(id, tmdb, host, version, isCurrent);
    };
  }
}
