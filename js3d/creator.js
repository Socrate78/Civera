// Création du personnage : les personnages sont ceux des planches de référence (assets/chars/).
// Pour l'instant : homme ou femme + pseudo. D'autres coupes, tenues et corps arriveront avec de nouvelles planches.
const $ = s => document.querySelector(s);
const img = src => { const i = new Image(); i.src = src; return i; };
const SPR = {};
for (const g of ['m', 'f']) for (const p of ['normal', 'walk', 'run', 'arme']) SPR[g + '_' + p] = img('assets/chars/' + g + '_' + p + '.png?v=1');

export function openCreator({ look, name, first, onDone }) {
  const L = { gender: look && look.gender === 'f' ? 'f' : 'm' };
  let flip = false, anim = 'normal', t = 0, raf = 0;
  const root = $('#creator');
  root.hidden = false;
  $('#crname').value = name || '';
  $('#crclose').hidden = !!first;
  for (const id of ['#crglasses', '#crchain', '#crrandom']) $(id).hidden = true;

  const rows = $('#crrows');
  rows.innerHTML = `
    <div class="crpick">
      <button data-pick="m"><img src="assets/chars/m_normal.png?v=1" alt=""><b>Homme</b></button>
      <button data-pick="f"><img src="assets/chars/f_normal.png?v=1" alt=""><b>Femme</b></button>
    </div>
    <div class="crposes" id="crposes"></div>
    <p class="crnote">Coupes de cheveux, tenues et corps musclés : ils seront ajoutés dès que leurs planches seront prêtes.</p>`;
  const prev = $('#crprev'), px = prev.getContext('2d');
  function draw() {
    const key = L.gender + '_' + (anim === 'marche' ? (Math.floor(t * 3) % 2 ? 'walk' : 'normal') : anim === 'course' ? (Math.floor(t * 4) % 2 ? 'run' : 'walk') : anim);
    const im = SPR[key];
    px.clearRect(0, 0, prev.width, prev.height);
    px.fillStyle = 'rgba(0,0,0,.18)'; px.beginPath(); px.ellipse(prev.width / 2, prev.height - 16, 50, 12, 0, 0, 7); px.fill();
    if (!im.complete || !im.naturalWidth) return;
    const s = (prev.height - 24) / 305, w = im.naturalWidth * s, h = im.naturalHeight * s;
    px.save(); px.translate(prev.width / 2, prev.height - 14 - h); if (flip) px.scale(-1, 1);
    px.drawImage(im, -w / 2, 0, w, h); px.restore();
  }
  function build() {
    rows.querySelectorAll('[data-pick]').forEach(b => b.classList.toggle('on', b.dataset.pick === L.gender));
    document.querySelectorAll('[data-gender]').forEach(b => b.classList.toggle('on', b.dataset.gender === L.gender));
    $('#crposes').innerHTML = ['normal', 'marche', 'course', 'arme'].map(a => `<button class="pill${a === anim ? ' on' : ''}" data-anim="${a}">${a[0].toUpperCase() + a.slice(1)}</button>`).join('');
    $('#crposes').querySelectorAll('[data-anim]').forEach(b => b.onclick = () => { anim = b.dataset.anim; build(); });
    draw();
  }
  rows.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { L.gender = b.dataset.pick; build(); });
  document.querySelectorAll('[data-gender]').forEach(b => b.onclick = () => { L.gender = b.dataset.gender; build(); });
  $('#crrotl').onclick = $('#crrotr').onclick = () => { flip = !flip; draw(); };
  $('#crwalk').onclick = () => { anim = anim === 'marche' ? 'normal' : 'marche'; build(); };
  const loop = now => { t = now / 1000; draw(); raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);
  const close = () => { root.hidden = true; cancelAnimationFrame(raf); };
  $('#crclose').onclick = close;
  $('#crgo').onclick = () => {
    const n = $('#crname').value.trim();
    if (!/^[A-Za-z0-9._-]{3,16}$/.test(n) && !$('#crname').disabled) { $('#crerr').textContent = 'Pseudo : 3 à 16 caractères (lettres, chiffres, . _ -)'; return; }
    $('#crerr').textContent = '';
    close();
    onDone({ ...L }, n);
  };
  build();
}
