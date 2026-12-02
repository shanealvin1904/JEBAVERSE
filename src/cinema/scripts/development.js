let earnedFeatureVersion = 0,
  earnedFilterRequest = 0,
  earnedDoubleBill = [],
  earnedBillVariation = 0;
function renderCharacterDevelopment(p) {
  const d = p?.development;
  if (!d) return '';
  return `<section class="development-card glass-panel" style="--character-accent:${p.character.color}"><div class="development-top"><img src="/cinema/avatars/${p.character.id}.svg" alt="${esc(p.character.name)}"><div><div class="eyebrow">YOUR ${esc(p.character.name.toUpperCase())} DEVELOPMENT / RANK ${d.rank} OF 5</div><h2>${esc(d.rankName)}</h2><p>${p.characterXP} character XP · ${p.closedChapters} chapters finished</p></div><button onclick="openEarnedAccess()">Your earned access · ${d.features.filter((f) => f.unlocked).length} / 4 ↗</button></div><div class="development-road" aria-label="Character ranks">${d.stages.map((stage) => `<span class="${stage.reached ? 'reached' : ''} ${stage.rank === d.rank ? 'current' : ''}" title="${esc(stage.name)} · ${stage.xp} XP & ${stage.chapters} ${stage.chapters === 1 ? 'chapter' : 'chapters'}"><b>${stage.reached && stage.rank < d.rank ? '✓' : stage.rank}</b><small>${esc(stage.name)}</small></span>`).join('')}</div><div class="development-next"><span>${d.nextRank ? `Next: <strong>${esc(d.nextRank.name)}</strong> · ${d.nextRank.xpRemaining} more XP & ${d.nextRank.chaptersRemaining} more finished chapters` : 'Your character has reached the final rank. Every earned feature is open.'}</span><div class="xp-track" role="progressbar" aria-label="Progress across XP and chapter requirements" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${d.percent}"><i style="width:${d.percent}%"></i></div></div><div class="development-traits">${d.traits.map((t) => `<div title="${esc(t.hint)}"><span>${esc(t.name)}<b>${t.value}<small>/100</small></b></span><div><i style="width:${t.value}%"></i></div><p>${esc(t.hint)}</p></div>`).join('')}</div><p class="development-note">Your choices and cinema activity shape these traits. Progress belongs to this character and stays saved when you switch.</p></section>`;
}
function renderEarnedFeatures(p) {
  const d = p?.development;
  if (!d) return '';
  return `<section class="earned-section"><div class="earned-heading"><div><div class="eyebrow">UNLOCK THE NEXT PART OF JEBAVERSE</div><h2>Premium, earned through your story.</h2><p>No payment. Develop ${esc(p.character.name)} to open new cinema tools.</p></div></div><div class="earned-grid">${d.features.map((f) => `<article class="earned-feature glass-panel ${f.unlocked ? 'unlocked' : 'locked'}"><div class="earned-feature-top"><span>${f.icon}</span><b>${f.unlocked ? '✓ UNLOCKED' : 'RANK ' + f.stage}</b></div><h3>${esc(f.name)}</h3><p>${esc(f.description)}</p><small>${f.unlocked ? 'Yours to use as ' + esc(p.character.name) : `${f.requiredXP} character XP + ${f.requiredChapters} finished ${f.requiredChapters === 1 ? 'chapter' : 'chapters'}`}</small><button onclick="openEarnedFeature('${f.id}')">${f.unlocked ? 'Open feature ↗' : 'See how to unlock ◇'}</button></article>`).join('')}</div></section>`;
}
function installDevelopmentAccount(host, p = journeyProgress) {
  if (!p?.development) return;
  const target = host.querySelector('#accountCharacter') || host;
  let panel = target.querySelector('[data-account-development]');
  if (!panel) {
    panel = document.createElement('div');
    panel.setAttribute('data-account-development', '');
    target.append(panel);
  }
  panel.innerHTML = renderCharacterDevelopment(p) + renderEarnedFeatures(p);
}
function openEarnedAccess() {
  if (!journeyProgress?.development) return;
  earnedFeatureVersion++;
  show(
    '<div class="eyebrow">' +
      esc(journeyProgress.character.name.toUpperCase()) +
      ' / YOUR EARNED ACCESS</div><h2>Your character opens new doors.</h2>' +
      renderCharacterDevelopment(journeyProgress) +
      renderEarnedFeatures(journeyProgress),
  );
}
function genreLabel(id) {
  return (
    {
      28: 'Action',
      12: 'Adventure',
      14: 'Fantasy',
      16: 'Animation',
      18: 'Drama',
      35: 'Comedy',
      53: 'Thriller',
      878: 'Science fiction',
      9648: 'Mystery',
    }[id] || 'Film'
  );
}
function earnedFilmCard(m) {
  const f = addMovie({
    ...m,
    genres: m.genres?.length
      ? m.genres
      : (m.genre_ids || []).map((id) => ({ id, name: genreLabel(id) })),
  });
  return `<button class="earned-film" onclick="detail(${f.id})"><img src="${esc(f.image || '/cinema/avatars/' + journeyProgress.character.id + '.svg')}" alt="${esc(f.title)} poster" loading="lazy"><strong>${esc(f.title)}</strong><small>${esc(String(f.year))}${m.runtime ? ' · ' + m.runtime + ' min' : ''}${m.vote_average ? ' · ' + Number(m.vote_average).toFixed(1) + '/10' : ''}</small><span>Explore the film ↗</span></button>`;
}
async function openEarnedFeature(id) {
  const p = journeyProgress,
    perk = p?.development?.features.find((f) => f.id === id);
  if (!perk) return;
  const version = ++earnedFeatureVersion;
  if (!perk.unlocked) {
    show(
      `<div class="eyebrow">${esc(p.character.name.toUpperCase())} / RANK ${perk.stage} ACCESS</div><h2>${esc(perk.name)}</h2><p>${esc(perk.description)}</p><div class="earned-lock-note"><strong>Earn ${perk.requiredXP} character XP and finish ${perk.requiredChapters} chapters.</strong><p>You have ${p.characterXP} XP and ${p.closedChapters} finished chapters. Finish your current story choice and cinema task, then save the ending to grow.</p></div><button class="primary" onclick="dialog.close();location.hash='journey'">Continue your character’s story ↗</button>`,
    );
    return;
  }
  if (id === 'passport') {
    show(
      `<div class="eyebrow">${esc(p.character.name.toUpperCase())} / EARNED CHARACTER PASSPORT</div><h2>${esc(p.development.rankName)}</h2><p>Your current rank, traits and achievements in a personal illustrated edition.</p><img class="collectible-art" src="/api/character-premium?feature=passport" alt="${esc(p.character.name)} character passport"><a class="collectible-download" href="/api/character-premium?feature=passport&download=1" download="${p.character.id}-passport.svg">Download your passport ↓</a><p class="collection-note">Original JEBAVERSE fan artwork. Your passport updates as your character develops.</p>`,
    );
    return;
  }
  if (id === 'filters') {
    show(
      `<div class="eyebrow">${esc(p.character.name.toUpperCase())} / SCENE FINDER</div><h2>Your taste, with finer control.</h2><p>Explore live film picks within your character’s world.</p><form id="earnedFilterForm" class="earned-filter-form"><label>Genre<select id="earnedGenre">${p.character.preferredGenres.map((g) => `<option value="${g}">${esc(genreLabel(g))}</option>`).join('')}</select></label><label>Decade<select id="earnedDecade"><option value="all">Any decade</option>${[2020, 2010, 2000, 1990, 1980, 1970, 1960, 1950, 1940].map((y) => `<option value="${y}">${y}s</option>`).join('')}</select></label><label>Minimum runtime<input id="earnedMin" type="number" min="30" max="400" value="45" required></label><label>Maximum runtime<input id="earnedMax" type="number" min="30" max="400" value="240" required></label><label>Minimum TMDB rating<select id="earnedRating">${[6, 6.5, 7, 7.5, 8, 8.5].map((n) => `<option value="${n}" ${n === 7 ? 'selected' : ''}>${n} / 10</option>`).join('')}</select></label><button class="primary" type="submit">Find films ↗</button></form><p id="earnedError" role="alert"></p><div id="earnedResults" class="earned-film-grid"></div>`,
    );
    document.querySelector('#earnedFilterForm').onsubmit = (e) => {
      e.preventDefault();
      loadEarnedFilters(version, e.submitter);
    };
    loadEarnedFilters(version);
    return;
  }
  show(
    `<div class="eyebrow">${esc(p.character.name.toUpperCase())} / ${esc(perk.name.toUpperCase())}</div><h2>${id === 'double' ? 'A programme from your character.' : 'Your cinema, in focus.'}</h2><div id="earnedResults"><p>Opening your earned feature…</p></div><p id="earnedError" role="alert"></p>`,
  );
  try {
    const data = await api(
      'character-premium?feature=' +
        id +
        (id === 'double' ? '&variation=' + earnedBillVariation : ''),
    );
    if (version !== earnedFeatureVersion || !document.querySelector('#earnedResults')) return;
    if (id === 'double') {
      earnedDoubleBill = data.results;
      document.querySelector('#earnedResults').innerHTML =
        `<h3>${esc(data.title)}</h3><p>${esc(data.why)}</p><div class="earned-film-grid double-bill">${data.results.map(earnedFilmCard).join('')}</div><p class="earned-runtime">${data.totalMinutes ? data.totalMinutes + ' minutes + your intermission' : 'Explore both films to see their running times.'}</p><div class="earned-actions"><button class="primary" onclick="saveEarnedDoubleBill(this)">Save this programme as a collection</button><button onclick="earnedBillVariation=(earnedBillVariation+1)%1001;openEarnedFeature('double')">Try another pairing ↻</button></div>`;
    } else document.querySelector('#earnedResults').innerHTML = renderCinemaInsights(data);
  } catch (error) {
    if (version === earnedFeatureVersion && document.querySelector('#earnedError'))
      document.querySelector('#earnedError').textContent = error.message;
  }
}
async function loadEarnedFilters(version, button) {
  const request = ++earnedFilterRequest;
  if (button) button.disabled = true;
  const host = document.querySelector('#earnedResults');
  if (!host) return;
  host.innerHTML = '<p>Finding your films…</p>';
  document.querySelector('#earnedError').textContent = '';
  const q = new URLSearchParams({
    feature: 'filters',
    genre: document.querySelector('#earnedGenre').value,
    decade: document.querySelector('#earnedDecade').value,
    min: document.querySelector('#earnedMin').value,
    max: document.querySelector('#earnedMax').value,
    rating: document.querySelector('#earnedRating').value,
  });
  try {
    const data = await api('character-premium?' + q);
    if (
      version !== earnedFeatureVersion ||
      request !== earnedFilterRequest ||
      !document.querySelector('#earnedResults')
    )
      return;
    document.querySelector('#earnedResults').innerHTML = data.results.length
      ? data.results.map(earnedFilmCard).join('')
      : '<p>No films match this combination. Try a wider runtime or another decade.</p>';
  } catch (error) {
    if (
      version === earnedFeatureVersion &&
      request === earnedFilterRequest &&
      document.querySelector('#earnedError')
    ) {
      document.querySelector('#earnedError').textContent = error.message;
      document.querySelector('#earnedResults').innerHTML = '';
    }
  } finally {
    if (request === earnedFilterRequest && button?.isConnected) button.disabled = false;
  }
}
async function saveEarnedDoubleBill(button) {
  if (earnedDoubleBill.length !== 2) return;
  const pair = earnedDoubleBill.map(addMovie);
  const prefix = journeyProgress.character.name + ' · ';
  if (
    !state.lists.some(
      (l) =>
        l.name?.startsWith(prefix) &&
        l.films?.length === 2 &&
        pair.every((f) => l.films.includes(f.id)),
    )
  )
    state.lists.push({
      id: crypto.randomUUID(),
      name: prefix + pair.map((f) => f.title).join(' × '),
      films: pair.map((f) => f.id),
    });
  if (button) button.disabled = true;
  try {
    if (save() === false) throw Error('Your account is still loading.');
    await cloudQueue;
    dialog.close();
    location.hash = 'lists';
    render();
    toast('Character double bill saved to your collections');
  } catch (error) {
    if (document.querySelector('#earnedError'))
      document.querySelector('#earnedError').textContent = error.message;
    if (button?.isConnected) button.disabled = false;
  }
}
function renderCinemaInsights(data) {
  const max = Math.max(1, ...data.genres.map((g) => g.count));
  return `<div class="insight-summary"><div><b>${data.entries}</b><span>diary entries</span></div><div><b>${data.uniqueFilms}</b><span>different films</span></div><div><b>${Math.round((data.totalMinutes / 60) * 10) / 10}</b><span>hours watched</span></div><div><b>${data.averageRating === null ? '—' : data.averageRating}</b><span>average / 5</span></div></div><h3>Your strongest genres</h3><div class="insight-bars">${data.genres.length ? data.genres.map((g) => `<div><span>${esc(g.name)} <b>${g.count}</b></span><i style="width:${(100 * g.count) / max}%"></i></div>`).join('') : '<p>Add films to your diary to start your insights.</p>'}</div><h3>The decades you revisit</h3><div class="insight-decades">${data.decades.map((d) => `<span>${esc(d.name)} <b>${d.count}</b></span>`).join('')}</div><p class="collection-note">${esc(data.note)}</p>`;
}
window.renderCharacterDevelopment = renderCharacterDevelopment;
window.renderEarnedFeatures = renderEarnedFeatures;
window.installDevelopmentAccount = installDevelopmentAccount;
