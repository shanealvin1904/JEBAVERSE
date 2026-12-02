let journeyProgress = null,
  journeyCatalog = [],
  journeyError = '',
  journeyRefreshing = false,
  rewardPopupTimer;
function updateJourneyHUD() {
  const button = document.querySelector('.app-header .account-link');
  if (button) {
    button.classList.add('journey-link');
    button.onclick = () => (location.hash = 'journey');
    button.innerHTML = journeyProgress
      ? '<img src="/cinema/avatars/' +
        journeyProgress.character.id +
        '.svg" alt=""><span>RANK ' +
        (journeyProgress.development?.rank || 1) +
        ' <b>' +
        esc(journeyProgress.development?.rankName || journeyProgress.character.name) +
        '</b></span>'
      : 'Your story ↗';
  }
  const link = document.querySelector('#nav a[href="#journey"]');
  if (link) {
    link.textContent = 'Your story';
    link.classList.toggle(
      'story-unread',
      !!journeyProgress?.story && !journeyProgress.story.closed,
    );
  }
  if (journeyProgress) window.renderCharacterBrand?.(journeyProgress.character.id);
}
function applyRewardTheme() {
  document.body.dataset.rewardTheme = journeyProgress?.theme || 'mint';
  if (journeyProgress?.themeColor)
    document.body.style.setProperty('--cyan', journeyProgress.themeColor);
}
function storyPromptKey() {
  return (
    'jeba-story-prompt:' +
    account?.id +
    ':' +
    journeyProgress?.character.id +
    ':' +
    journeyProgress?.story?.day
  );
}
function journeyBanner() {
  document.querySelector('.home-story-prompt')?.remove();
  document.querySelector('.journey-signal')?.remove();
  if (!journeyProgress || page() !== 'discover' || document.querySelector('#search').value.trim())
    return;
  let dismissed = false;
  try {
    dismissed = sessionStorage.getItem(storyPromptKey()) === 'dismissed';
  } catch {}
  if (dismissed) return;
  const c = journeyProgress.character,
    s = journeyProgress.story,
    done = s?.closed,
    prompt = document.createElement('section');
  prompt.className = 'home-story-prompt glass-panel';
  prompt.innerHTML =
    '<img src="/cinema/avatars/' +
    c.id +
    '.svg" alt=""><div><span class="eyebrow">' +
    esc(c.name.toUpperCase()) +
    ' / YOUR DAILY STORY</span><strong>' +
    esc(
      done
        ? 'Today’s chapter is complete.'
        : s?.missed
          ? 'Your comeback chapter is ready.'
          : 'Your next chapter is waiting.',
    ) +
    '</strong><p>' +
    esc(s?.title || 'A short story. A choice. One daily task.') +
    '</p></div><button onclick="location.hash=\'journey\'">' +
    (done ? 'View your story' : 'Explore your story') +
    ' ↗</button><button class="prompt-dismiss" onclick="dismissStoryPrompt()" aria-label="Dismiss today’s story reminder">×</button>';
  main.prepend(prompt);
}
function dismissStoryPrompt() {
  try {
    sessionStorage.setItem(storyPromptKey(), 'dismissed');
  } catch {}
  document.querySelector('.home-story-prompt')?.remove();
}
window.updateJourneyProgress = function (progress, notify = false) {
  if (!progress?.character || !Number.isFinite(progress.xp)) return;
  if (journeyProgress && progress.xp < journeyProgress.xp) return;
  const previous = journeyProgress,
    firstCharacter = !window.jebaActiveCharacter;
  if (!('story' in progress) && previous?.character.id === progress.character.id)
    progress.story = previous.story;
  journeyProgress = progress;
  journeyError = '';
  window.jebaActiveCharacter = progress.character;
  applyRewardTheme();
  updateJourneyHUD();
  if (page() === 'journey') renderJourney();
  else if (
    firstCharacter &&
    accountReady &&
    page() === 'discover' &&
    !document.querySelector('#search').value
  )
    render();
  else journeyBanner();
  if (page() === 'account') window.installDevelopmentAccount?.(main, progress);
  if (
    notify &&
    previous?.character.id === progress.character.id &&
    (progress.development?.rank || 0) > (previous.development?.rank || 0)
  )
    toast(
      progress.character.name +
        ' developed: ' +
        progress.development.rankName +
        ' · New access unlocked',
    );
  if (notify && previous && progress.xp > previous.xp) {
    let popup = document.querySelector('#rewardPopup');
    if (!popup) {
      popup = document.createElement('div');
      popup.id = 'rewardPopup';
      popup.setAttribute('role', 'status');
      document.body.append(popup);
    }
    popup.innerHTML =
      '<span>✧</span><div><strong>+' +
      (progress.xp - previous.xp) +
      ' XP</strong><small>' +
      (progress.story?.completed && !previous.story?.completed
        ? 'Daily task complete'
        : 'Progress saved to your account') +
      '</small></div>';
    popup.classList.add('visible');
    clearTimeout(rewardPopupTimer);
    rewardPopupTimer = setTimeout(() => popup.classList.remove('visible'), 3500);
  }
};
window.refreshJourney = async function () {
  if (!account || !accountReady || journeyRefreshing) return;
  journeyRefreshing = true;
  try {
    const [data, catalog] = await Promise.all([
      api('check-in', {}),
      journeyCatalog.length ? Promise.resolve({ characters: journeyCatalog }) : api('characters'),
    ]);
    journeyCatalog = catalog.characters;
    window.updateJourneyProgress(data.progress);
  } catch (error) {
    journeyError = error.message;
    if (page() === 'journey') renderJourney();
  } finally {
    journeyRefreshing = false;
  }
};
const shortDay = (day) =>
  new Date(day + 'T12:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
function rewardRequirement(r, p = journeyProgress) {
  if (r.decisions)
    return 'Finish a chapter on the ' + (p.development?.paths[r.path] || 'chosen') + ' path';
  if (r.chapters) return `${p.closedChapters} / ${r.chapters} story chapters finished`;
  return r.tasks
    ? `${p.completedTasks} / ${r.tasks} daily tasks completed`
    : r.days
      ? `${p.characterDays} / ${r.days} days played as ${p.character.name}`
      : `${p.characterXP} / ${r.xp} ${p.character.name} XP`;
}
function rewardProgress(r, p = journeyProgress) {
  if (r.decisions) return r.unlocked ? 100 : 0;
  if (r.chapters) return Math.min(100, (100 * p.closedChapters) / r.chapters);
  return Math.min(
    100,
    100 *
      (r.tasks
        ? p.completedTasks / r.tasks
        : r.days
          ? p.characterDays / r.days
          : p.characterXP / Math.max(1, r.xp)),
  );
}
function renderJourney() {
  if (document.querySelector('#search').value.trim()) return;
  if (!journeyProgress?.story) {
    main.innerHTML =
      '<div class="empty">' +
      esc(journeyError || 'Opening your story…') +
      '<br><button onclick="refreshJourney()">Try again</button></div>';
    return;
  }
  const p = journeyProgress,
    c = p.character,
    s = p.story,
    m = s.cinema;
  if (
    window.JebaEpilogue?.mount({
      progress: p,
      userId: account?.id || '',
      host: main,
      onText: () => renderJourney(),
      onContinue: async () => {
        if (!journeyProgress.story.epilogueRead) await api('story-epilogue', {});
        else renderJourney();
      },
    })
  )
    return;
  const opening = !s.epilogueRead || window.JebaEpilogue?.textMode(),
    path = m?.paths || ['Steady', 'Daring'];
  const next =
      p.vault.find((r) => !r.claimed && r.unlocked && (r.decisions || r.kind === 'book')) ||
      p.vault.find((r) => !r.claimed && r.unlocked) ||
      p.vault.find((r) => !r.claimed && r.kind === 'book'),
    reset = new Date(s.nextAt).toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });
  main.innerHTML = `<div class="story-simple story-cinematic character-screenplay"><section class="simple-story-heading"><div><div class="eyebrow">${esc(c.name.toUpperCase())} / AN ORIGINAL JEBAVERSE FAN STORY</div><h1>${esc(m?.title || p.world)}</h1><p>${esc(m?.logline || 'Your choices shape what happens next.')}</p></div><div class="story-header-actions"><button onclick="replayStoryEpilogue()">▶ Watch epilogue</button><button onclick="openStoryCollection()">Your collection · ${p.vault.filter((r) => r.claimed).length} ↗</button></div></section>${window.renderCharacterDevelopment?.(p) || ''}<div class="cinema-episode-heading"><span>${opening ? 'EPILOGUE / THE ENDING COMES FIRST' : esc(m?.actLabel || 'YOUR NEXT CHAPTER')}</span><b>${m ? `EPISODE ${m.episode} / ${m.total}${m.season > 1 ? ' · ENCORE ' + m.season : ''}` : 'CHAPTER ' + s.chapter}</b></div><section class="simple-story-card glass-panel chapter-panel" style="--character-accent:${c.color}"><div class="chapter-illustration" aria-hidden="true"><div class="chapter-orbit"></div><img src="/cinema/avatars/${c.id}.svg" alt=""><span>${opening ? '00 / EPILOGUE' : 'CHAPTER ' + String(s.chapter).padStart(2, '0')}</span></div><div class="chapter-reading"><div class="eyebrow">${opening ? 'A GLIMPSE OF THE ENDING' : esc(m?.slug || p.world)}</div><h2>${esc(opening ? s.epilogue.title : s.title)}</h2>${opening ? `<p class="chapter-quote">“${esc(s.epilogue.caption)}”</p><p class="simple-story-prose">${esc(s.epilogue.text)}</p><p class="chapter-hint">Rewind from this ending. Your decisions will explain how ${esc(c.name)} reached it.</p><button class="primary story-next" onclick="readOpeningEpilogue(this)">${s.epilogueRead ? 'Continue my story' : 'I’ve read the epilogue · Begin chapter ' + s.chapter} ↗</button>` : `${s.missed ? '<p class="simple-story-recap">Welcome back. Your unfinished chapter and everything you earned are still here.</p>' : ''}${s.branchText ? `<div class="previously-on"><small>BECAUSE OF YOUR LAST CHOICE</small><p>${esc(s.branchText)}</p></div>` : ''}<p class="simple-story-prose">${esc(s.text)}</p>${m?.dialogue?.map((line) => `<blockquote class="character-dialogue"><span>${esc(line.speaker)}</span><p>“${esc(line.line)}”</p></blockquote>`).join('') || ''}${s.choice < 0 ? `<div class="story-step-label">${esc(c.name.toUpperCase())} HAS A DECISION TO MAKE</div><div class="story-choices">${s.choices.map((choice) => `<button onclick="chooseDailyStory(${choice.id})"><strong>${esc(choice.label)}</strong><small>${esc(choice.path || path[choice.id])} · pressure ${choice.id === 0 ? '−1' : '+1'}</small><b>Up to +${choice.id === 0 ? 10 : 15} XP ↗</b></button>`).join('')}</div><p class="chapter-hint">This choice is saved. It develops ${esc(c.name)}’s traits and can change the next chapter’s task.</p>` : `<div class="story-chosen"><span>✓ ${esc(s.choices[s.choice].label)} · ${esc(path[s.choice])}</span><p>${esc(s.outcome)}</p></div>${!s.completed ? `<div class="chapter-task"><div class="eyebrow">CINEMA MISSION / UP TO +25 BONUS XP</div><h3>${esc(s.task.title)}</h3><p>${esc(s.task.description)}</p><button onclick="dailyStoryTask()">${s.task.action === 'review' ? 'Write a review' : s.task.action === 'collection' ? 'Create a collection' : 'Log a film'} ↗</button></div>` : !s.closed ? `<div class="chapter-resolution"><div class="eyebrow">THE NEXT SHOT</div><h3>${esc(m?.hook || 'Your decision has consequences.')}</h3><p>Your cinema mission is complete. Save this chapter’s ending to advance your character development and unlock the ${esc(path[s.choice])} poster.</p><button class="primary" onclick="finishStoryChapter(this)">Save the ending · Develop ${esc(c.name)} ✧</button></div>` : `<div class="chapter-resolution"><div class="eyebrow">✓ CHAPTER SAVED / ${esc(path[s.choice].toUpperCase())} CUT</div><h3>${esc(m?.hook || 'Another chapter is waiting.')}</h3><p>${s.canAdvance ? 'Your next chapter is ready.' : 'The next chapter opens at ' + esc(reset) + '.'} Your character development and poster unlock are saved.</p><button onclick="openStoryCollection()">Collect your artwork ✧</button>${s.canAdvance ? '<button class="primary" onclick="refreshJourney()">Open the next chapter ↗</button>' : ''}</div>`}`}${m?.legacy ? `<details class="story-memory"><summary>Your earlier decisions still matter</summary><p>${esc(m.legacy)}</p></details>` : ''}`}</div></section>${next ? `<section class="next-artwork glass-panel"><img src="/api/collectible-preview/${next.id}" alt="${esc(next.name)}" onerror="this.onerror=null;this.src='/cinema/avatars/${c.id}.svg'"><div><div class="eyebrow">${next.unlocked ? 'READY TO COLLECT' : 'YOUR NEXT COLLECTIBLE'}</div><h3>${esc(next.name)}</h3><p>${esc(rewardRequirement(next, p))}</p><div class="xp-track"><i style="width:${rewardProgress(next, p)}%"></i></div></div><button onclick="${next.unlocked ? `claimCharacterReward('${next.id}',this)` : 'openStoryCollection()'}">${next.unlocked ? 'Claim your reward ✧' : 'Explore rewards ↗'}</button></section>` : ''}${window.renderEarnedFeatures?.(p) || ''}<div class="simple-story-bottom"><span>${s.loginStreak} day login streak · ${p.characterXP} ${esc(c.name)} XP · ${p.closedChapters} finished chapters</span><button onclick="location.href='login.html?step=character'">Change character ↗</button></div><details class="story-extra glass-panel"><summary>How this character’s story and unlocks work</summary><p>Watch the epilogue, choose a path, finish a cinema mission and save the ending. Every character has a separate original eight-episode fan story. After the finale, encore chapters let you explore other choices while keeping your achievements.</p><p>${esc(path[0])} choices award up to 10 XP and lower pressure. ${esc(path[1])} choices award up to 15 XP and raise pressure. Your choices affect later narration, traits and tasks. Feature unlocks require both character XP and finished chapters; other characters’ progress cannot unlock this path.</p><p>Missed days never remove earned XP, ranks, collectibles or features. Daily action XP is capped at ${p.dailyLimit}. Character development and earned access are for fun and require no payment.</p><p>${esc(s.metric)}: ${s.tension} / 5 · ${esc(s.status)}</p></details><details class="story-extra glass-panel"><summary>Previously on ${esc(m?.title || p.world)}</summary><p>${esc(c.perk)} ${esc(c.tradeoff)}</p><p>${esc(p.mission.badge)} · ${p.mission.progress} / ${p.mission.goal} complete.</p><div class="story-timeline">${s.history.map((h) => `<article><span>${shortDay(h.day)} · CHAPTER ${h.chapter}</span><h3>${esc(h.title)}</h3><p>${h.closed ? 'Ending saved' : h.completed ? 'Mission finished · save the ending' : 'Chapter in progress'}</p></article>`).join('')}</div></details></div>`;
}

function rewardCard(r, p = journeyProgress) {
  return `<article class="vault-card glass-panel ${r.unlocked ? '' : 'vault-locked'}" style="--character-accent:${p.character.color}"><button class="vault-preview ${r.kind}" onclick="${r.claimed ? `viewCollectible('${r.id}')` : `previewReward('${r.id}')`}" aria-label="Preview ${esc(r.name)}"><img class="vault-original" src="${r.claimed ? '/api/collectible/' : '/api/collectible-preview/'}${r.id}" alt="${esc(r.name)} artwork" loading="lazy"><span class="vault-status">${r.claimed ? 'COLLECTED' : r.unlocked ? 'READY' : 'LOCKED'}</span></button><div class="vault-description"><small>${esc(r.subtitle)}</small><h3>${esc(r.name)}</h3><p>${r.claimed ? '✓ In your collection' : esc(rewardRequirement(r, p))}</p><button ${!r.unlocked ? 'disabled' : ''} onclick="${r.claimed ? (r.kind === 'theme' ? `equipRewardTheme('${r.id}',this)` : `viewCollectible('${r.id}')`) : `claimCharacterReward('${r.id}',this)`}">${r.claimed ? (r.kind === 'theme' ? (p.theme === r.id ? '✓ Equipped' : 'Equip theme') : 'Open artwork ↗') : r.unlocked ? 'Claim reward ✧' : 'Keep exploring'}</button></div></article>`;
}
function openStoryCollection() {
  const p = journeyProgress;
  if (!p) return;
  show(
    `<div class="eyebrow">${esc(p.character.name.toUpperCase())} / YOUR COLLECTION</div><h2>Something worth earning.</h2><p class="collection-note">Finish a chapter to unlock the poster for your chosen path. Finish 2 chapters for a four-page original fan comic with your own ending. Movie posters unlock after 3 and 7 daily tasks.</p><div class="story-collection-grid">${p.vault.map((r) => rewardCard(r, p)).join('')}</div><p class="collection-note">Film artwork is supplied through TMDB and belongs to its respective rights holders. JEBAVERSE comic-style covers and keepsakes are original fan art. Unlocking adds artwork to your account’s collection; it does not transfer copyright.</p>`,
  );
}
async function chooseDailyStory(choice) {
  document.querySelectorAll('.story-choices button').forEach((b) => (b.disabled = true));
  try {
    await api('story-choice', { choice });
    toast('Your choice is saved');
  } catch (error) {
    report(error);
    await refreshJourney();
  }
}
function dailyStoryTask() {
  const action = journeyProgress?.story?.task.action;
  if (action === 'review') compose();
  else if (action === 'collection') newList();
  else openLog();
}
function exploreCharacterPath() {
  if (!journeyProgress) return;
  state.discoveryGenre = String(journeyProgress.character.preferredGenres[0]);
  save();
  if (page() === 'films') render();
  else location.hash = 'films';
}
async function equipRewardTheme(theme, button) {
  button.disabled = true;
  try {
    await api('reward-theme', { theme });
    toast('Your theme is equipped');
    if (dialog.open) openStoryCollection();
  } catch (error) {
    report(error);
    button.disabled = false;
  }
}
async function claimCharacterReward(id, button) {
  button.disabled = true;
  try {
    await api('claim-reward', { id });
    toast('Added to your collection');
    if (journeyProgress.vault.find((r) => r.id === id)?.kind === 'theme') {
      if (dialog.open) openStoryCollection();
    } else viewCollectible(id);
  } catch (error) {
    report(error);
    button.disabled = false;
  }
}
function previewReward(id) {
  const r = journeyProgress?.vault.find((r) => r.id === id);
  if (!r) return;
  show(
    `<div class="eyebrow">YOUR NEXT CHARACTER REWARD</div><h2>${esc(r.name)}</h2><img class="collectible-art" src="/api/collectible-preview/${r.id}" alt="${esc(r.name)}"><p>${esc(rewardRequirement(r))}. ${r.unlocked ? 'This reward is ready to claim.' : 'Finish your daily tasks or keep earning character XP to unlock it.'}</p><button onclick="openStoryCollection()">← Back to collection</button>`,
  );
}
function viewCollectible(id) {
  const r = journeyProgress?.vault.find((r) => r.id === id && r.claimed);
  if (!r) return;
  if (r.kind === 'book') {
    openComicBook(id);
    return;
  }
  show(
    `<div class="eyebrow">YOUR COLLECTION / ${r.kind === 'movie-art' ? 'MOVIE ARTWORK' : esc(r.kind.toUpperCase())}</div><h2>${esc(r.name)}</h2><img class="collectible-art" src="/api/collectible/${r.id}" alt="${esc(r.name)}"><a class="collectible-download" href="/api/collectible/${r.id}?download=1" download="${r.id}.${r.kind === 'movie-art' ? 'jpg' : 'svg'}">Download artwork ↓</a><p class="collectible-note">${r.kind === 'movie-art' ? `Film artwork via <a href="https://www.themoviedb.org/movie/${r.tmdb}" target="_blank" rel="noopener">TMDB</a> · © respective rights holders` : 'Original JEBAVERSE fan art · Your personal edition'}</p><button onclick="openStoryCollection()" style="margin-top:15px">← Your collection</button>`,
  );
}
const journeyPreviousRender = render;
render = function () {
  journeyPreviousRender();
  if (page() === 'journey') renderJourney();
  updateJourneyHUD();
  journeyBanner();
  applyRewardTheme();
  if (page() === 'account') window.installDevelopmentAccount?.(main);
};
const journeyPreviousLog = openLog;
openLog = function (id = 0) {
  journeyPreviousLog(id);
  const note = document.createElement('p');
  note.className = 'reward-hint';
  note.textContent =
    journeyProgress?.character.id === 'batman'
      ? 'For Batman’s mystery task, choose a mystery or thriller and write at least 80 characters.'
      : 'New films in your diary can count toward today’s task.';
  document.querySelector('#review')?.after(note);
};
const journeyPreviousCompose = compose;
compose = function () {
  journeyPreviousCompose();
  const field = document.querySelector('#postbody');
  if (field) {
    const note = document.createElement('p');
    note.className = 'reward-hint';
    note.textContent =
      'Write at least 80 characters. Your first review of a film can count toward a review task.';
    field.after(note);
  }
};
const journeyPreviousEditList = editList;
editList = function (index) {
  journeyPreviousEditList(index);
  const note = document.createElement('p');
  note.className = 'reward-hint';
  note.textContent =
    'Choose at least 3 different films. A new collection can count toward a collection task.';
  document.querySelector('#listname')?.after(note);
};
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && accountReady) window.refreshJourney();
});
let storyMidnightTimer;
function scheduleStoryRefresh() {
  clearTimeout(storyMidnightTimer);
  const next = (Math.floor(Date.now() / 86400000) + 1) * 86400000;
  storyMidnightTimer = setTimeout(
    () => {
      if (!document.hidden && accountReady) window.refreshJourney();
      scheduleStoryRefresh();
    },
    next - Date.now() + 1000,
  );
}
scheduleStoryRefresh();
render();

async function readOpeningEpilogue(button) {
  button.disabled = true;
  try {
    window.JebaEpilogue?.dismiss();
    if (!journeyProgress.story.epilogueRead) await api('story-epilogue', {});
    else renderJourney();
    window.scrollTo({ top: 0, behavior: 'instant' });
    toast('Your story is ready');
  } catch (e) {
    report(e);
    button.disabled = false;
  }
}
async function finishStoryChapter(button) {
  button.disabled = true;
  try {
    await api('story-close', {});
    toast('Chapter saved. Your choice poster is ready.');
  } catch (e) {
    report(e);
    button.disabled = false;
  }
}
let comicReader = null;
async function openComicBook(id) {
  try {
    const d = await api('comic/' + id);
    comicReader = { id, edition: d, page: 0 };
    renderComicPage();
  } catch (e) {
    report(e);
  }
}
function turnComicPage(direction) {
  if (!comicReader) return;
  comicReader.page = Math.max(
    0,
    Math.min(comicReader.edition.pages.length - 1, comicReader.page + direction),
  );
  renderComicPage();
}
function renderComicPage() {
  const { id, edition: e, page } = comicReader,
    p = e.pages[page];
  show(
    '<div class="eyebrow">JEBAVERSE ORIGINALS / YOUR CHOICE EDITION</div><h2>' +
      esc(e.title) +
      '</h2><p class="comic-caption">' +
      esc(p.title) +
      ' · ' +
      esc(e.path) +
      '</p><img class="comic-page" src="/api/comic/' +
      id +
      '?page=' +
      page +
      '" alt="' +
      esc(p.panels.join(' ')) +
      '"><div class="comic-controls"><button ' +
      (page === 0 ? 'disabled' : '') +
      ' onclick="turnComicPage(-1)">← Previous</button><span>Page ' +
      (page + 1) +
      ' / ' +
      e.pages.length +
      '</span><button ' +
      (page === e.pages.length - 1 ? 'disabled' : '') +
      ' onclick="turnComicPage(1)">Next →</button></div><a class="collectible-download" href="/api/comic/' +
      id +
      '?download=book" download="' +
      id +
      '.html">Download complete comic ↓</a><p class="collection-note">' +
      esc(e.note) +
      '</p><button onclick="openStoryCollection()">← Your collection</button>',
  );
}

function replayStoryEpilogue() {
  window.JebaEpilogue?.replay();
  renderJourney();
}
