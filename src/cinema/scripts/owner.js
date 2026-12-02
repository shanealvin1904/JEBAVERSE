const ownerHost = document.querySelector('#owner');
let ownerPage = 0,
  ownerQuery = '',
  ownerSearchTimer,
  ownerRequest = 0;
const e = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const names = {
  batman: 'Batman',
  'spider-man': 'Spider-Man',
  'darth-vader': 'Darth Vader',
  'iron-man': 'Iron Man',
  'harry-potter': 'Harry Potter',
  joker: 'Joker',
};
const when = (value) =>
  value
    ? new Date(value).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Before tracking';
async function ownerAPI(path) {
  const response = await fetch('/api/' + path, { cache: 'no-store' }),
    data = await response.json();
  if (!response.ok) throw Error(data.error || 'Could not load the member dashboard.');
  return data;
}
async function bootOwner() {
  try {
    const identity = await ownerAPI('me');
    if (!identity.user) {
      location.replace('login.html?intent=login');
      return;
    }
    window.renderCharacterBrand?.(identity.user.character);
    if (!identity.isOwner) {
      ownerHost.innerHTML =
        '<div class="owner-empty glass-panel"><h1>This is the owner’s control room.</h1><p>Your personal progress is available in Journey.</p><a href="index.html#journey">Return to your story ↗</a></div>';
      return;
    }
    ownerHost.innerHTML =
      '<section class="owner-heading"><div><div class="eyebrow">OWNER ACCESS / LIVE ACCOUNT RECORDS</div><h1>Your universe, growing.</h1><p>Track registrations, returning members and character collections. Every number comes from saved account activity.</p></div><button onclick="copyJoinLink()">Copy the join link ↗</button></section><div id="ownerMetrics" class="owner-metrics"></div><div class="owner-toolbar"><label for="memberSearch">Find a member by screen name or account ID<input type="search" id="memberSearch" placeholder="Search your members…" maxlength="60"></label><button onclick="loadMembers()">↻ Refresh</button></div><div class="member-table glass-panel" id="members"><div class="loading">Loading members…</div></div><div id="ownerPager" class="owner-pager"></div><div class="owner-privacy glass-panel">Only your owner account can read this dashboard. It shows screen names, usernames, account email addresses, character, XP, claimed collectibles and visit dates. Personal diary content is excluded. Sign-in is managed by ChatGPT. New visitors can create a JEBAVERSE profile from the shared link; reviews they publish are visible in the community.</div>';
    document.querySelector('#memberSearch').oninput = (event) => {
      clearTimeout(ownerSearchTimer);
      ownerQuery = event.target.value.trim();
      ownerPage = 0;
      ownerSearchTimer = setTimeout(loadMembers, 280);
    };
    await loadMembers();
  } catch (error) {
    ownerHost.innerHTML =
      '<div class="owner-empty glass-panel"><h1>Control room unavailable.</h1><p>' +
      e(error.message) +
      '</p><button onclick="bootOwner()">Try again</button></div>';
  }
}
async function loadMembers() {
  const version = ++ownerRequest;
  try {
    const data = await ownerAPI(
      'owner/members?q=' + encodeURIComponent(ownerQuery) + '&page=' + ownerPage,
    );
    if (version !== ownerRequest) return;
    const s = data.summary;
    document.querySelector('#ownerMetrics').innerHTML = [
      ['REGISTERED PROFILES', s.total],
      ['SETUP COMPLETED', s.ready],
      ['ACTIVE TODAY', s.active_today],
      ['ACTIVE IN 7 DAYS', s.active_week],
    ]
      .map(
        ([label, value]) =>
          '<article class="glass-panel"><span>' +
          label +
          '</span><b>' +
          Number(value) +
          '</b></article>',
      )
      .join('');
    document.querySelector('#members').innerHTML = data.members.length
      ? '<table><thead><tr><th>MEMBER</th><th>CHARACTER</th><th>ACCOUNT XP</th><th>COLLECTIBLES</th><th>VISIT DAYS</th><th>REGISTERED</th><th>LAST SEEN</th></tr></thead><tbody>' +
        data.members
          .map(
            (m) =>
              '<tr><td><b>' +
              e(m.name) +
              '</b><small>' +
              e(m.username ? '@' + m.username : m.id) +
              '</small><small>' +
              e(
                m.email
                  ? m.email + (m.email_verified ? ' · confirmed' : ' · unverified')
                  : 'ChatGPT account',
              ) +
              '</small><small>' +
              (!m.onboarded ? 'Character setup pending' : 'Profile ready') +
              '</small></td><td><div class="member-character"><img src="/cinema/avatars/' +
              (names[m.character] ? m.character : 'batman') +
              '.svg" alt="">' +
              e(names[m.character] || m.character) +
              '</div></td><td>' +
              Number(m.xp) +
              '</td><td>' +
              Number(m.collectibles) +
              '</td><td>' +
              Number(m.visit_days) +
              '</td><td>' +
              when(m.created_at) +
              '</td><td>' +
              when(m.last_seen) +
              '</td></tr>',
          )
          .join('') +
        '</tbody></table>'
      : '<div class="owner-empty">' +
        (ownerQuery
          ? 'No matching members.'
          : 'Your first members will appear here after signing in.') +
        '</div>';
    document.querySelector('#ownerPager').innerHTML =
      '<button ' +
      (ownerPage === 0 ? 'disabled' : 'onclick="ownerPage--;loadMembers()"') +
      '>← Previous</button><span>' +
      data.total +
      ' matching member' +
      (data.total === 1 ? '' : 's') +
      ' · Page ' +
      (ownerPage + 1) +
      '</span><button ' +
      ((ownerPage + 1) * data.pageSize >= data.total
        ? 'disabled'
        : 'onclick="ownerPage++;loadMembers()"') +
      '>Next →</button>';
  } catch (error) {
    if (version === ownerRequest)
      document.querySelector('#members').innerHTML =
        '<div class="owner-empty">' +
        e(error.message) +
        '<br><button onclick="loadMembers()">Try again</button></div>';
  }
}
async function copyJoinLink() {
  const link = location.origin + '/cinema/login.html';
  try {
    await navigator.clipboard.writeText(link);
    const notice = document.querySelector('#toast');
    notice.textContent = 'Join link copied';
    notice.style.display = 'block';
    setTimeout(() => (notice.style.display = 'none'), 3000);
  } catch {
    const box = document.createElement('input');
    box.value = link;
    box.readOnly = true;
    box.setAttribute('aria-label', 'JEBAVERSE join link');
    ownerHost.prepend(box);
    box.select();
  }
}
bootOwner();
