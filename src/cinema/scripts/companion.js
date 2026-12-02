/* Original code-drawn character companions. Progress always comes from the account API. */
const companionLines = {
  batman: 'Gotham remembers every choice.',
  'spider-man': 'One small choice. A little more hero.',
  'darth-vader': 'Your next decision shapes the Force.',
  'iron-man': 'A better suit starts with a better idea.',
  'harry-potter': 'Your next chapter is a little more magical.',
  joker: 'Every good story needs a surprise.',
};
function characterFigure(character, rank = 1) {
  const id = ['batman', 'spider-man', 'darth-vader', 'iron-man', 'harry-potter', 'joker'].includes(
    character,
  )
    ? character
    : 'batman';
  const capes = {
    batman:
      '<path class="companion-cape" d="M115 130Q77 174 65 286L112 262 135 284 160 260 186 283 211 260 256 285Q240 181 204 130Z" fill="#101b2a" stroke="#526275"/>',
    'darth-vader':
      '<path class="companion-cape" d="M113 127Q79 164 66 291Q157 315 255 291Q243 168 207 127Z" fill="#11151c" stroke="#485362"/>',
    'harry-potter':
      '<path class="companion-cape" d="M116 130Q92 185 83 289L146 274 160 294 176 274 237 289Q230 181 204 130Z" fill="#191622" stroke="#65565b"/>',
  };
  const head = {
    batman:
      '<path d="M124 92L125 42 143 66Q160 60 178 66L197 42 198 99 183 120 139 120Z" fill="#1c2a3b" stroke="#8292a6"/><path class="companion-eyes" d="M133 88L150 92 135 96ZM185 88L169 92 184 96Z" fill="#c5fff1"/><path d="M143 104L177 104 171 119 149 119Z" fill="#cbb49c"/>',
    'spider-man':
      '<ellipse cx="160" cy="87" rx="38" ry="44" fill="#c8344e" stroke="#f27b83"/><path d="M124 76L195 99M125 99L194 76M160 44V129M130 60Q160 100 190 60M126 111Q160 76 194 111" fill="none" stroke="#702c43" stroke-width="2"/><path class="companion-eyes" d="M130 75Q148 79 152 97Q133 107 130 75ZM190 75Q172 79 168 97Q187 107 190 75Z" fill="#e3fff8" stroke="#171e30" stroke-width="4"/>',
    'darth-vader':
      '<path d="M126 66Q160 35 194 66L207 113 185 132H134L112 113Z" fill="#17202b" stroke="#758292"/><path d="M160 48V111M127 69L117 110M193 69L204 110" stroke="#607081" fill="none"/><path class="companion-eyes" d="M127 84Q143 75 153 88L152 95H131ZM193 84Q177 75 167 88L168 95H189Z" fill="#e65c6d"/><path d="M160 96L145 121H176Z" fill="#05090f" stroke="#8291a0"/><path d="M154 111V121M160 108V121M167 111V121" stroke="#a6b8c7"/>',
    'iron-man':
      '<path d="M127 65L145 48H176L194 66V105L177 127H144L126 105Z" fill="#bc3243" stroke="#f29f67"/><path d="M138 64L151 69H170L183 63 185 101 174 115H147L135 101Z" fill="#d3a455"/><path class="companion-eyes" d="M139 85L154 88V94H139ZM181 85L167 88V94H181Z" fill="#c0ffff"/><path d="M150 107H173" stroke="#5a4a3e" stroke-width="4"/>',
    'harry-potter':
      '<ellipse cx="160" cy="88" rx="35" ry="39" fill="#cdb69d"/><path d="M123 87L119 58 138 61 142 42 154 52 173 41 181 55 202 59 194 90 179 68 164 76 146 69Z" fill="#24252c" stroke="#61707b"/><g fill="none" stroke="#101925" stroke-width="3"><circle cx="145" cy="88" r="12"/><circle cx="176" cy="88" r="12"/><path d="M157 87H164"/></g><path d="M164 61L157 71 164 70 160 79" fill="none" stroke="#9e6d68"/><path d="M151 108Q160 114 171 107" fill="none" stroke="#79595a"/>',
    joker:
      '<ellipse cx="160" cy="87" rx="35" ry="42" fill="#d8e0cd"/><path d="M124 86L118 62 134 61 138 42 154 49 170 39 181 52 200 54 195 84 178 62 158 71 140 63Z" fill="#69a965" stroke="#abcf7f"/><path class="companion-eyes" d="M133 87L151 90M169 90L187 85" stroke="#3c4150" stroke-width="5"/><path d="M135 103Q160 129 186 102L177 117 147 120Z" fill="#ac4359"/><path d="M143 108Q159 119 179 107" stroke="#eff3db" stroke-width="4" fill="none"/>',
  };
  const torso = {
    batman:
      '<path d="M118 133L143 123H178L203 133 194 218H125Z" fill="#344353" stroke="#83939f"/><path d="M139 156L147 169 155 162 160 170 166 162 174 169 183 156 174 181H147Z" fill="#e0bf63"/><path d="M126 210H193V223H126Z" fill="#c6a757"/>',
    'spider-man':
      '<path d="M117 136L142 126H178L204 136 192 220H129Z" fill="#b9344f" stroke="#e1818a"/><path d="M129 165L145 189 139 218H129ZM192 165L176 189 183 218H192Z" fill="#204b70"/><path d="M160 147V193M150 156L170 180M170 156L150 180M144 169H176" stroke="#172639" stroke-width="4"/>',
    'darth-vader':
      '<path d="M118 137L142 130H180L203 137 194 224H126Z" fill="#26313c" stroke="#7d8b97"/><path d="M132 146H188M132 154H188" stroke="#a4b2bf"/><rect x="143" y="164" width="36" height="34" rx="3" fill="#0b111a"/><path d="M149 171H156M166 171H173M149 182H156" stroke="#e9787f" stroke-width="4"/><path d="M166 182H173M149 191H173" stroke="#a9d4e4" stroke-width="3"/><path d="M127 216H194" stroke="#81919e" stroke-width="7"/>',
    'iron-man':
      '<path d="M117 136L143 124 160 139 177 124 203 136 194 217 175 229H145L126 216Z" fill="#a93143" stroke="#e29677"/><path d="M124 145L143 146 148 161H133ZM196 145L178 146 172 161H187Z" fill="#c79a52"/><circle class="companion-reactor" cx="160" cy="169" r="14" fill="#bafff3" stroke="#3aaaba" stroke-width="6"/><path d="M137 203L153 211H168L184 203" fill="none" stroke="#e4b17a" stroke-width="5"/>',
    'harry-potter':
      '<path d="M119 137L143 127H179L203 137 192 224H128Z" fill="#2d3442" stroke="#6c8291"/><path d="M142 129L160 178 179 129" fill="#c6c8ba"/><path d="M153 139L160 150 166 139 164 177H155Z" fill="#ac4c50"/><path d="M140 128L144 167 160 180 177 161 182 128" fill="none" stroke="#97754c" stroke-width="7"/>',
    joker:
      '<path d="M118 136L143 127H179L203 136 195 230 162 220 127 230Z" fill="#634a88" stroke="#ac8fbd"/><path d="M143 130L160 180 178 130" fill="#75a06a"/><path d="M154 138L160 148 166 138 164 174H156Z" fill="#d89965"/><path d="M142 129L133 156 153 172M179 129L188 156 168 172" fill="none" stroke="#b293bb" stroke-width="3"/>',
  };
  const armColor =
      id === 'spider-man'
        ? '#bd3952'
        : id === 'iron-man'
          ? '#b33745'
          : id === 'joker'
            ? '#634a88'
            : id === 'harry-potter'
              ? '#272a3a'
              : '#2a3544',
    legColor =
      id === 'spider-man'
        ? '#244b70'
        : id === 'iron-man'
          ? '#ac3444'
          : id === 'joker'
            ? '#4b3d67'
            : '#25303d';
  const prop =
    id === 'darth-vader'
      ? '<g class="companion-prop"><path d="M213 196L246 105" stroke="#ef7185" stroke-opacity=".18" stroke-width="19"/><path d="M213 196L246 105" stroke="#ffb3b9" stroke-width="5"/><path d="M209 205L216 184" stroke="#aab9c6" stroke-width="8"/></g>'
      : id === 'harry-potter'
        ? '<g class="companion-prop"><path d="M211 195L238 144" stroke="#ad895f" stroke-width="5"/><path class="companion-spark" d="M241 128V148M231 138H251M234 131L248 145M248 131L234 145" stroke="#f2d498" stroke-width="2"/></g>'
        : id === 'joker'
          ? '<g class="companion-prop"><rect x="209" y="169" width="28" height="41" rx="3" fill="#d8dfcb" transform="rotate(15 220 190)"/><path d="M224 178L217 187 223 197 230 188Z" fill="#9c4b6c"/></g>'
          : id === 'spider-man'
            ? '<path class="companion-prop" d="M223 167Q278 126 244 55M244 55L229 63M244 55L248 73" fill="none" stroke="#acdcdf" stroke-width="2"/>'
            : '';
  return `<svg class="companion-figure character-${id} rank-${Math.max(1, Math.min(5, rank))}" viewBox="0 0 320 340" role="img" aria-label="${esc(id.replaceAll('-', ' '))} character at rank ${rank}"><ellipse class="companion-ground" cx="160" cy="304" rx="100" ry="18" fill="var(--character-accent)" opacity=".08"/><ellipse cx="160" cy="304" rx="89" ry="16" fill="none" stroke="var(--character-accent)" opacity=".35"/><g class="companion-aura" fill="none" stroke="var(--character-accent)"><circle cx="160" cy="165" r="120" opacity=".2"/><path d="M44 99L63 80M258 248L278 228M43 228L61 248M258 80L278 100" stroke-width="3"/></g><g class="companion-body">${capes[id] || ''}<g class="companion-legs" fill="${legColor}" stroke="#83929e"><path d="M130 213H157L153 287 126 289 126 275Z"/><path d="M164 213H191L196 279 193 289H166Z"/><path d="M126 277H153V297H116L118 288ZM166 277H194L205 291V298H166Z" fill="${id === 'iron-man' ? '#b47842' : '#162332'}"/></g><path d="M120 139Q102 150 96 191L104 211 118 205 135 157Z" fill="${armColor}" stroke="#83929e"/><g class="companion-arm"><path d="M197 139Q218 151 226 185L217 207 203 201 185 155Z" fill="${armColor}" stroke="#83929e"/>${prop}</g>${torso[id]}<g class="companion-head">${head[id]}</g>${id === 'iron-man' ? '<path class="companion-thruster" d="M127 300L135 327 143 300M176 300L184 327 191 300" fill="#adfff5" opacity=".7"/>' : ''}<g class="companion-rank-spark" fill="var(--character-accent)"><path d="M79 117L84 130 97 135 84 140 79 153 74 140 61 135 74 130Z"/><path d="M245 243L249 252 258 256 249 260 245 269 241 260 232 256 241 252Z"/></g></g></svg>`;
}
function companionTask(p) {
  const s = p.story;
  if (!s?.epilogueRead)
    return {
      label: 'Watch your opening epilogue',
      hint: 'Meet your character’s world in a short animated scene.',
    };
  if (s.choice < 0)
    return {
      label: 'Make your next story choice',
      hint: 'Two paths. Choose the one that feels like your character.',
    };
  if (!s.completed) return { label: s.task.title, hint: s.task.description };
  if (!s.closed)
    return {
      label: 'Save this chapter’s ending',
      hint: 'Your mission is done. Save the ending to develop your character.',
    };
  return {
    label: 'Your chapter is saved',
    hint: s.canAdvance
      ? 'Your next chapter is ready to explore.'
      : 'Explore films while your next chapter gets ready.',
  };
}
function companionNextUnlock(p) {
  const d = p.development;
  if (d.rank < 2) return 'Poster studio';
  if (d.rank < 3) return 'Backdrop studio';
  return d.features.find((f) => !f.unlocked)?.name || 'All character features unlocked';
}
function companionCard(p, compact = false) {
  if (!p?.development)
    return '<section class="companion-card compact"><span class="eyebrow">YOUR CHARACTER</span><p>Loading your progress…</p></section>';
  const d = p.development,
    t = companionTask(p),
    next = d.nextRank,
    taskButton = compact
      ? 'Explore your story ↗'
      : p.story?.closed
        ? 'Explore your story ↗'
        : 'Continue this chapter ↓';
  return `<section class="companion-card ${compact ? 'compact' : 'development-card'}" style="--character-accent:${esc(p.character.color)}"><div class="companion-stage"><span class="companion-stage-label">${esc(p.character.name.toUpperCase())} / LVL ${d.rank}</span><button class="companion-touch" onclick="animateCompanion(this)" aria-label="Animate ${esc(p.character.name)}">${characterFigure(p.character.id, d.rank)}</button><span class="companion-flavor">${esc(companionLines[p.character.id])}</span></div><div class="companion-copy"><div class="eyebrow">Your progress</div><h2>${esc(d.rankName)}</h2><div class="companion-stats"><span><b>${p.characterXP}</b> XP</span><span><b>${p.closedChapters}</b> chapters saved</span><span>Rank <b>${d.rank} / 5</b></span></div><div class="companion-progress" role="progressbar" aria-label="Progress to your next character rank" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${d.percent}"><i style="width:${d.percent}%"></i></div><p class="companion-unlock">${next ? `NEXT UNLOCK <strong>${esc(companionNextUnlock(p))}</strong><span>${next.xpRemaining ? next.xpRemaining + ' XP' : ''}${next.xpRemaining && next.chaptersRemaining ? ' + ' : ''}${next.chaptersRemaining ? next.chaptersRemaining + ' more ' + (next.chaptersRemaining === 1 ? 'chapter' : 'chapters') : ''} to go</span>` : '✓ Every character feature is yours.'}</p><div class="companion-next"><small>Next in your story</small><h3>${esc(t.label)}</h3>${compact ? '' : `<p>${esc(t.hint)}</p>`}<button class="primary" onclick="${compact ? "location.hash='journey'" : 'continueCompanionStory()'}">${taskButton}</button></div>${compact ? '' : `<div class="companion-unlocked"><button onclick="explainArtwork('poster')">${d.rank >= 2 ? '✓' : '◇'} Poster studio</button><button onclick="explainArtwork('backdrop')">${d.rank >= 3 ? '✓' : '◇'} Backdrop studio</button><button onclick="openStoryCollection()">Your artwork ↗</button></div>`}</div></section>`;
}
function animateCompanion(button) {
  button.classList.remove('companion-wave');
  void button.offsetWidth;
  button.classList.add('companion-wave');
  setTimeout(() => button.classList.remove('companion-wave'), 1200);
}
function continueCompanionStory() {
  if (page() !== 'journey') {
    location.hash = 'journey';
    return;
  }
  document.querySelector('.chapter-panel')?.scrollIntoView({
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    block: 'start',
  });
}
function explainArtwork(kind) {
  const p = journeyProgress,
    rank = kind === 'poster' ? 2 : 3,
    unlocked = p?.development?.rank >= rank;
  show(
    `<div class="eyebrow">YOUR CINEMA / YOUR ART DIRECTION</div><h2>${kind === 'poster' ? 'Poster' : 'Backdrop'} studio</h2><p>${unlocked ? '✓ Unlocked. Open any film and choose “Change ' + kind + '” to select its artwork. Your choices are saved to your account.' : 'Reach rank ' + rank + ' as ' + esc(p?.character?.name || 'your character') + ' to choose alternate ' + kind + ' images. Finish chapters and earn XP through your story.'}</p><button class="primary" onclick="dialog.close();location.hash='films'">${unlocked ? 'Find a film ↗' : 'Explore films ↗'}</button>${unlocked ? '' : '<button onclick="dialog.close();location.hash=\'journey\'">Continue your story ↗</button>'}`,
  );
}
const detailedEarnedFeatures = renderEarnedFeatures;
renderCharacterDevelopment = function (p) {
  return companionCard(p);
};
renderEarnedFeatures = function (p) {
  return `<details class="earned-tool-drawer"><summary><span>Your cinema tools</span><b>${p.development.features.filter((f) => f.unlocked).length} / 4 unlocked ＋</b></summary>${detailedEarnedFeatures(p)}</details>`;
};
window.renderCharacterDevelopment = renderCharacterDevelopment;
window.renderEarnedFeatures = renderEarnedFeatures;
window.characterFigure = characterFigure;
