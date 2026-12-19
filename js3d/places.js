// Le guide réutilise les portes réelles et le même chemin que le clic au sol.
export function installGuide(canvas,rooms,player,go){
  const button=canvas.parentElement;
  button.tabIndex=0;
  button.role='button';
  button.title='Adresses de Miami';
  button.setAttribute('aria-label',button.title);
  const panel=document.createElement('dialog');
  panel.id='places';
  panel.innerHTML='<header>MIAMI · ADRESSES <button aria-label="Fermer">×</button></header><small>Choisis un lieu pour y aller à pied.</small><section></section>';
  document.body.appendChild(panel);
  const list=panel.querySelector('section');
  panel.querySelector('button').onclick=()=>panel.close();
  function open(){
    list.replaceChildren();
    const distance=p=>Math.hypot(p.door.x+.5-player.x,p.door.y+.5-player.y);
    for(const place of Object.values(rooms).sort((a,b)=>distance(a)-distance(b))){
      const row=document.createElement('button');
      row.textContent=place.name;
      const n=document.createElement('small');
      n.textContent=Math.round(distance(place))+' cases';
      row.append(n);
      row.onclick=()=>{if(go(place.door)) panel.close();else n.textContent='Inaccessible';};
      list.append(row);
    }
    panel.showModal();
  }
  button.onclick=open;
  button.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}};
}
