// Éditeur CIVORA : avatars dessinés avec le générateur pixel art Habbo déjà présent dans le projet.
import { makeFrame, DEFAULT_LOOK, SKIN, HAIR, CLOTH, HAIRSTYLES, TOPS, BOTTOMS, SHOES, HATS, BEARDS, EYES } from './habbo.js?v=41';
import { cleanAvatar } from './looks.js?v=41';
const $ = s => document.querySelector(s);
const previewCache = new Map();
const LABELS = {
  build:{mince:'Mince',standard:'Standard',sport:'Musclé',large:'Fort'},
  uniform:{civil:'Civil',patrouille:'Patrouille'},
  protection:{discret:'Discret',police:'Police',swat:'SWAT',camo:'Camouflage',olive:'Olive'}, skin: SKIN, hair: HAIR, hairStyle: null, beard: BEARDS, eyes: EYES, top: TOPS, topColor: CLOTH, bottom: BOTTOMS, bottomColor: CLOTH, shoes: SHOES, shoesColor: CLOTH, hat: HATS, hatColor: CLOTH };
const TITLES = {build:'Morphologie',uniform:'Uniforme RP',protection:'Style du gilet', skin:'Teint', hair:'Couleur des cheveux', hairStyle:'Coiffure', beard:'Barbe', eyes:'Yeux', top:'Haut', topColor:'Couleur du haut', bottom:'Bas', bottomColor:'Couleur du bas', shoes:'Chaussures', shoesColor:'Couleur des chaussures', hat:'Accessoire', hatColor:'Couleur de l’accessoire' };
const PRICE = { hairStyle:45, hair:25, beard:30, top:80, topColor:20, bottom:70, bottomColor:20, shoes:55, shoesColor:20, hat:35, hatColor:20, skin:0, eyes:0 };
const frameFor = (anim, t) => anim === 'marche' ? ['w0','w1','w2','w3'][Math.floor(t * 7) % 4] : anim === 'assis' ? 'sit' : 'idle';
export function openCreator({ look, name, birthDate = '', first, onDone, unlocked = ['classique'], unlockedItems = [], onBuy = () => false, context = 'creator' }) {
  const L = cleanAvatar(look || DEFAULT_LOOK), owned = new Set(unlockedItems);
  let previewVest=false;
  let view = 'front', anim = 'debout', t = 0, raf = 0;
  const root = $('#creator'); root.hidden = false;
  $('#crname').value = name || ''; $('#crname').hidden = context !== 'creator';
  let birth = $('#crbirth');
  if (!birth) { const wrap = document.createElement('label'); wrap.id = 'crbirthwrap'; wrap.style.cssText = 'display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:800;color:#302a34'; wrap.textContent = 'Date de naissance'; birth = document.createElement('input'); birth.id = 'crbirth'; birth.type = 'date'; birth.max = new Date().toISOString().slice(0,10); birth.style.cssText = 'padding:10px;border:2px solid #1d1a1e;border-radius:9px;font:700 15px system-ui'; wrap.appendChild(birth); $('#crname').insertAdjacentElement('beforebegin', wrap); }
  birth.value = birthDate || ''; birth.disabled = context !== 'creator';
  $('#crbirthwrap').hidden = context !== 'creator';
  $('#crclose').hidden = !!first;
  for (const id of ['#crglasses','#crchain','#crrandom']) $(id).hidden = context!=='creator';
  for(const part of ['glasses','chain']) $('#cr'+part).onclick=()=>{L[part]=!L[part];build();};
  $('#crrandom').onclick=()=>{
    for(const k of ['skin','hair','hairStyle','eyes','top','topColor','bottom','bottomColor','shoes','shoesColor']){
      const keys=Object.keys(options(k)); L[k]=keys[Math.floor(Math.random()*keys.length)];
    }
    L.uniform='civil'; build();
  };
  const rows = $('#crrows');
  rows.innerHTML = '<div class="crpick"><button data-pick="m"><b>Homme</b></button><button data-pick="f"><b>Femme</b></button></div><div id="crmod"></div><div class="crposes" id="crposes"></div><p class="crnote" id="crnote"></p>';
  rows.querySelector('.crpick').hidden = context !== 'creator';
  const prev = $('#crprev'), px = prev.getContext('2d');
  const note = $('#crnote');
  if(context==='creator'){
    const outfits=document.createElement('div'); outfits.className='crposes';
    rows.prepend(outfits);
    const key='civora:tenues:'; const slot=i=>key+(document.getElementById('crname').value.trim()||name)+':'+i;
    const parts=['uniform','protection','top','topColor','bottom','bottomColor','shoes','shoesColor','hat','hatColor','chain','glasses'];
    for(let i=1;i<=3;i++){
      const load=document.createElement('button'),store=document.createElement('button');
      load.className=store.className='pill';load.textContent='Tenue '+i;store.textContent='＋';
      store.title='Enregistrer la tenue '+i;
      store.onclick=()=>{
        try{localStorage.setItem(slot(i),JSON.stringify(Object.fromEntries(parts.map(k=>[k,L[k]]))));note.textContent='Tenue '+i+' enregistrée sur cet appareil.';}
        catch{note.textContent='Stockage indisponible.';}
      };
      load.onclick=()=>{
        try{
          const data=JSON.parse(localStorage.getItem(slot(i)));
          if(!data){note.textContent='Utilise ＋ pour garder cette tenue.';return;}
          const restored=cleanAvatar({...L,...data});
          for(const k of parts) L[k]=restored[k];
          build();
        }catch{note.textContent='Tenue indisponible.';}
      };
      outfits.append(load,store);
    }
  }
  function draw() {
    px.clearRect(0,0,prev.width,prev.height); px.imageSmoothingEnabled = false;
    px.fillStyle = 'rgba(0,0,0,.18)'; px.beginPath(); px.ellipse(prev.width/2,prev.height-16,50,12,0,0,Math.PI*2); px.fill();
    const frame = frameFor(anim,t), cacheKey = Number(previewVest)+JSON.stringify(L) + '|' + view + '|' + frame;
    let sprite = previewCache.get(cacheKey); if (!sprite) { sprite = makeFrame({...L,vest:previewVest}, view, frame); previewCache.set(cacheKey, sprite); }
    const scale = Math.min((prev.width-80)/sprite.width,(prev.height-50)/sprite.height);
    const w=sprite.width*scale,h=sprite.height*scale; px.drawImage(sprite,(prev.width-w)/2,prev.height-18-h,w,h);
  }
  function fields() {
    if (context === 'barber_men' || context === 'barber_women') return ['hairStyle','hair','beard'];
    if (context === 'clothing_store') return ['top','topColor','bottom','bottomColor','shoes','shoesColor','hat','hatColor'];
    return ['build','uniform','protection','skin','hair','hairStyle','beard','eyes','top','topColor','bottom','bottomColor','shoes','shoesColor','hat','hatColor'];
  }
  function options(field) {
    if (field === 'hairStyle') return HAIRSTYLES[L.gender];
    if (field === 'bottom' && L.gender === 'm') { const { jupe, ...masculin } = BOTTOMS; return masculin; }
    if (field === 'beard' && L.gender === 'f') return { aucune:'Aucune' };
    return LABELS[field];
  }
  function build() {
    rows.querySelectorAll('[data-pick]').forEach(b=>b.classList.toggle('on',b.dataset.pick===L.gender));
    for(const part of ['glasses','chain']) $('#cr'+part).classList.toggle('on',L[part]);
    const mod=$('#crmod');
    mod.innerHTML=fields().map(field=>{
      const opts=options(field), entries=Object.entries(opts||{});
      return '<div class="crlabel">'+TITLES[field]+'</div><div class="crposes">'+entries.map(([value,label])=>{
        const id=field+':'+value, selected=L[field]===value, locked=context!=='creator'&&!owned.has(id)&&value!==DEFAULT_LOOK[field]&&!selected;
        if(label.startsWith('#')) label='<i style="background:'+label+'"></i> '+value;
        const price=PRICE[field]||25;
        return '<button class="pill'+(selected?' on':'')+'" data-field="'+field+'" data-value="'+value+'">'+label+(locked?' · $'+price:'')+'</button>';
      }).join('')+'</div>';
    }).join('');
    mod.querySelectorAll('[data-field]').forEach(b=>b.onclick=()=>{
      const field=b.dataset.field,value=b.dataset.value,id=field+':'+value;
      const locked=context!=='creator'&&!owned.has(id)&&value!==DEFAULT_LOOK[field];
      if(locked){const price=PRICE[field]||25;if(!onBuy(id,price)){note.textContent='Solde insuffisant : il faut $'+price+'.';return;}owned.add(id);}
      if(field==='protection'||field==='uniform'||field==='build') previewVest=field==='protection';
      L[field]=value; if(L.gender==='f')L.beard='aucune'; note.textContent=locked?'Article acheté et ajouté à ton dressing.':'Personnalisation mise à jour.'; build();
    });
    $('#crposes').innerHTML=[['debout','Debout'],['marche','Marcher'],['dos','De dos'],['assis','Assis']].map(([a,n])=>'<button class="pill'+(a===anim?' on':'')+'" data-anim="'+a+'">'+n+'</button>').join('');
    $('#crposes').querySelectorAll('[data-anim]').forEach(b=>b.onclick=()=>{anim=b.dataset.anim;if(anim==='dos')view='back';else view='front';build();});
    note.textContent=context==='barber_men'||context==='barber_women'?'Barbier : choisis une coiffure et confirme pour enregistrer ton nouveau look.':context==='clothing_store'?'Vice Fashion : essaie les articles et achète-les avec ton argent.':'Chaque détail est dessiné en pixels avec le générateur graphique de CIVORA.';
    draw();
  }
  rows.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{L.gender=b.dataset.pick;if(L.gender==='f')L.beard='aucune';L.hairStyle=Object.hasOwn(HAIRSTYLES[L.gender],L.hairStyle)?L.hairStyle:Object.keys(HAIRSTYLES[L.gender])[0];build();});
  $('#crrotl').onclick=()=>{view=view==='front'?'back':'front';draw();}; $('#crrotr').onclick=$('#crrotl').onclick;
  $('#crwalk').onclick=()=>{anim=anim==='marche'?'debout':'marche';build();};
  const loop=now=>{t=now/1000;draw();raf=requestAnimationFrame(loop);}; raf=requestAnimationFrame(loop);
  const close=()=>{root.hidden=true;cancelAnimationFrame(raf);}; $('#crclose').onclick=close;
  $('#crgo').textContent=context==='creator'?'C’est parti !':'Enregistrer';
  $('#crgo').onclick=()=>{
    const n=$('#crname').value.trim();
    if(context==='creator'&&!/^[A-Za-z0-9._-]{3,16}$/.test(n)){ $('#crerr').textContent='Pseudo : 3 à 16 caractères (lettres, chiffres, . _ -)';return; }
    const bd=$('#crbirth').value;
    if(context==='creator'&&(!bd||Number.isNaN(Date.parse(bd))||new Date(bd)>new Date())){$('#crerr').textContent='Indique une date de naissance valide.';return;}
    $('#crerr').textContent='';close();onDone(cleanAvatar(L),n,bd);
  };
  build();
}
