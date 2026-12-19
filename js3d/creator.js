// Création du personnage : sprites des planches de référence (assets/chars/).
// Homme ou femme ; pour l'homme, tenues et coupe de la planche « Personnalisation modulaire » (assets/chars/mod/).
import { TENUES, COUPES, cleanAvatar } from './looks.js?v=42';
const $ = s => document.querySelector(s);
const imgs = {};
const img = src => imgs[src] || (imgs[src] = Object.assign(new Image(), { src }));
let META = null;
const metaReady = Promise.all([fetch('assets/chars/chars.json?v=2').then(r => r.json()), fetch('assets/chars/mod/mod.json?v=1').then(r => r.json())])
  .then(([a, b]) => { META = { ...a, ...b }; });

// image (clé de sprite) à afficher pour une apparence, une animation et un instant
function spriteKey(L, anim, t) {
  const modular = L.gender === 'm' && L.tenue !== 'classique';
  if (modular) {
    const p = 'm_' + L.tenue + '_' + L.coupe + '_';
    if (anim === 'marche') return p + 'f' + (1 + Math.floor(t * 6) % 4);
    if (anim === 'dos') return p + 'b' + (1 + Math.floor(t * 6) % 4);
    if (anim === 'assis') return p + 'assise';
    return p + 'debout';
  }
  const g = L.gender + '_';
  if (anim === 'marche') return g + (Math.floor(t * 3) % 2 ? 'walk' : 'normal');
  if (anim === 'dos') return g + 'dos' + (1 + Math.floor(t * 6) % 4);
  if (anim === 'assis') return g + 'chaise';
  return g + 'normal';
}
const srcOf = key => key.includes('_') && key.split('_').length > 3 ? 'assets/chars/mod/' + key + '.png?v=1' : 'assets/chars/' + key + '.png?v=2';

export function openCreator({ look, name, birthDate = '', first, context = 'creator', onDone, unlocked = ['classique'], onBuy = () => false }) {
  const L = cleanAvatar(look);
  let flip = false, anim = 'debout', t = 0, raf = 0;
  const root = $('#creator');
  root.hidden = false;
  $('#crname').value = name || '';
  let birth = $('#crbirth');
  if (!birth) { const wrap = document.createElement('label'); wrap.id = 'crbirthwrap'; wrap.style.cssText = 'display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:800;color:#302a34'; wrap.textContent = 'Date de naissance'; birth = document.createElement('input'); birth.id = 'crbirth'; birth.type = 'date'; birth.max = new Date().toISOString().slice(0,10); birth.style.cssText = 'padding:10px;border:2px solid #1d1a1e;border-radius:9px;font:700 15px system-ui'; wrap.appendChild(birth); $('#crname').insertAdjacentElement('beforebegin', wrap); }
  birth.value = birthDate || ''; birth.disabled = context !== 'creator';
  $('#crbirthwrap').style.display = context === 'creator' ? 'flex' : 'none';
  $('#crname').hidden = context !== 'creator';
  $('#crgo').textContent = context === 'creator' ? 'C’est parti !' : 'Enregistrer';
  $('#crclose').hidden = !!first;
  for (const id of ['#crglasses', '#crchain', '#crrandom']) $(id).hidden = true;

  const rows = $('#crrows');
  rows.innerHTML = `
    <div class="crpick">
      <button data-pick="m"><img src="assets/chars/m_normal.png?v=1" alt=""><b>Homme</b></button>
      <button data-pick="f"><img src="assets/chars/f_normal.png?v=1" alt=""><b>Femme</b></button>
    </div>
    <div id="crmod"></div>
    <div class="crposes" id="crposes"></div>
    <p class="crnote" id="crnote"></p>`;
  rows.querySelector('.crpick').hidden = context !== 'creator';
  const prev = $('#crprev'), px = prev.getContext('2d');
  function draw() {
    px.clearRect(0, 0, prev.width, prev.height);
    px.fillStyle = 'rgba(0,0,0,.18)'; px.beginPath(); px.ellipse(prev.width / 2, prev.height - 16, 50, 12, 0, 0, 7); px.fill();
    if (!META) return;
    const key = spriteKey(L, anim, t), m = META[key], im = img(srcOf(key));
    if (!m || !im.complete || !im.naturalWidth) return;
    const U = (prev.height - 40) / 1.75, w = m[0] / m[2] * U, h = m[1] / m[2] * U;   // même échelle qu'en jeu (1,6 case = taille du perso)
    const f = anim === 'dos' ? !flip : flip;
    px.save(); px.translate(prev.width / 2, prev.height - 14 - h); if (f) px.scale(-1, 1);
    px.drawImage(im, -w / 2, 0, w, h); px.restore();
  }
  function build() {
    rows.querySelectorAll('[data-pick]').forEach(b => b.classList.toggle('on', b.dataset.pick === L.gender));
    document.querySelectorAll('[data-gender]').forEach(b => b.classList.toggle('on', b.dataset.gender === L.gender));
    const mod = $('#crmod');
    if (L.gender === 'm') {
      const prices = { bomber: 150, cuir: 200, torse: 250 };
      mod.innerHTML = `<div class="crlabel">Vestiaire · Tenues possédées</div><div class="crposes">${Object.entries(TENUES).filter(([k]) => unlocked.includes(k)).map(([k, n]) => `<button class="pill${L.tenue === k ? ' on' : ''}" data-tenue="${k}">${n}</button>`).join('')}</div>` +
        `<div class="crlabel">Boutique · Débloquer</div><div class="crposes">${Object.entries(TENUES).filter(([k]) => k !== 'classique' && !unlocked.includes(k)).map(([k, n]) => `<button class="pill" data-buy="${k}">${n} · ${prices[k]}</button>`).join('') || '<small>Toutes les tenues sont débloquées.</small>'}</div>` +
        (L.tenue !== 'classique' ? `<div class="crlabel">Coiffure</div><div class="crposes">${Object.entries(COUPES).map(([k, n]) => `<button class="pill${L.coupe === k ? ' on' : ''}" data-coupe="${k}">${n}</button>`).join('')}</div>` : '');
      mod.querySelectorAll('[data-tenue]').forEach(b => b.onclick = () => { L.tenue = b.dataset.tenue; build(); });
      mod.querySelectorAll('[data-coupe]').forEach(b => b.onclick = () => { L.coupe = b.dataset.coupe; build(); });
      mod.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => {
        const key = b.dataset.buy;
        if (onBuy(key, prices[key])) { unlocked.push(key); L.tenue = key; build(); }
      });
    } else mod.innerHTML = '';
    $('#crnote').textContent = L.gender === 'f' ? 'Vestiaire féminin : les planches de vêtements dédiées seront ajoutées dans une prochaine collection.' : 'Les tenues achetées restent débloquées sur cet appareil.';
    $('#crposes').innerHTML = [['debout', 'Debout'], ['marche', 'Marche'], ['dos', 'De dos'], ['assis', 'Assis']].map(([a, n]) => `<button class="pill${a === anim ? ' on' : ''}" data-anim="${a}">${n}</button>`).join('');
    $('#crposes').querySelectorAll('[data-anim]').forEach(b => b.onclick = () => { anim = b.dataset.anim; build(); });
    // précharge les images de l'apparence choisie
    for (const a of ['debout', 'marche', 'dos', 'assis']) for (let k = 0; k < 4; k++) img(srcOf(spriteKey(L, a, k / 6 + .01)));
    draw();
  }
  rows.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { L.gender = b.dataset.pick; Object.assign(L, cleanAvatar(L)); build(); });
  document.querySelectorAll('[data-gender]').forEach(b => b.onclick = () => { L.gender = b.dataset.gender; Object.assign(L, cleanAvatar(L)); build(); });
  $('#crrotl').onclick = $('#crrotr').onclick = () => { flip = !flip; draw(); };
  $('#crwalk').onclick = () => { anim = anim === 'marche' ? 'debout' : 'marche'; build(); };
  const loop = now => { t = now / 1000; draw(); raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);
  metaReady.then(build);
  const close = () => { root.hidden = true; cancelAnimationFrame(raf); };
  $('#crclose').onclick = close;
  $('#crgo').onclick = () => {
    const n = $('#crname').value.trim();
    if (!/^[A-Za-z0-9._-]{3,16}$/.test(n) && !$('#crname').disabled) { $('#crerr').textContent = 'Pseudo : 3 à 16 caractères (lettres, chiffres, . _ -)'; return; }
    $('#crerr').textContent = '';
    const bd = $('#crbirth').value;
    if (context==='creator' && (!bd || Number.isNaN(Date.parse(bd)) || new Date(bd) > new Date())) { $('#crerr').textContent = 'Indique une date de naissance valide.'; return; }
    close();
    onDone(cleanAvatar(L), n, bd);
  };
  build();
}
