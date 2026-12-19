// Shared catalogue: prices and ownership are authoritative on the server.
import {styles} from './styles.js';
export const paidStyles=Object.freeze({
  cuir:{price:200,shop:'clothing_store',gender:'m'},
  torse:{price:250,shop:'clothing_store',gender:'m'},
  cut_afro:{price:65,shop:'barber_men',gender:'m'},
  ...Object.fromEntries(Object.entries(styles).filter(([,v])=>v[2]).map(([id,[gender,,shop,price]])=>[id,{gender,shop,price}]))
});
export function styleKeys(ids, legacyLook){
  const legacy=[legacyLook?.sheet,legacyLook?.tenue,legacyLook?.coupe==='afro'?'cut_afro':null];
  return [...new Set([...(Array.isArray(ids)?ids:[]),...legacy].filter(id=>typeof id==='string'&&Object.hasOwn(paidStyles,id)))];
}
export function ownedTenues(ids){
  return ['classique','bomber',...styleKeys(ids).filter(id=>id==='cuir'||id==='torse')];
}
export function checkOwnedLook(look,ids){
  const result={...look}, owned=styleKeys(ids);
  if(Object.hasOwn(paidStyles,result.sheet)&&!owned.includes(result.sheet))result.sheet='';
  if(Object.hasOwn(paidStyles,result.tenue)&&!owned.includes(result.tenue))result.tenue='classique';
  if(result.coupe==='afro'&&!owned.includes('cut_afro'))result.coupe='chauve';
  return result;
}
export function purchaseStyle(state,id,room){
  if(typeof id!=='string'||!Object.hasOwn(paidStyles,id))return 'Article inconnu.';
  const item=paidStyles[id];
  if(state.styles.includes(id))return '';
  if(room!==item.shop||state.look?.gender!==item.gender||!state.gear?.hp)return 'Article indisponible ici.';
  if(!Number.isFinite(state.cash)||state.cash<item.price)return 'Solde insuffisant : '+item.price+' $.';
  state.cash-=item.price;state.styles.push(id);return '';
}
