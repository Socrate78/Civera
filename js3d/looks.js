// Apparences CIVORA : données partagées entre le client et le serveur.
import { DEFAULT_LOOK, SKIN, HAIR, CLOTH, HAIRSTYLES, TOPS, BOTTOMS, SHOES, HATS, BEARDS, EYES } from './habbo.js';
import {styles} from './styles.js';
export const TENUES = { classique: 'Classique', bomber: 'Bomber + cargo', cuir: 'Cuir + baggy', torse: 'Torse nu + baggy' };
export const COUPES = { chauve: 'Rasé', afro: 'Afro dégradé' };
const ALLOWED = {
  build:['mince','standard','sport','large'], mass:[0,1,2,3], uniform:['civil','patrouille'],
  protection:['discret','police','swat','camo','olive'],
  gender: ['m','f'], skin: Object.keys(SKIN), hair: Object.keys(HAIR), hairStyle: [...new Set([...Object.keys(HAIRSTYLES.m), ...Object.keys(HAIRSTYLES.f)])],
  beard: Object.keys(BEARDS), eyes: Object.keys(EYES), top: Object.keys(TOPS), topColor: Object.keys(CLOTH), bottom: Object.keys(BOTTOMS), bottomColor: Object.keys(CLOTH),
  shoes: Object.keys(SHOES), shoesColor: Object.keys(CLOTH), hat: Object.keys(HATS), hatColor: Object.keys(CLOTH), physique: ['normal','athletique','muscle']
};
export function cleanAvatar(l) {
  const out = { ...DEFAULT_LOOK };
  if (!l || typeof l !== 'object') return out;
  for (const [k, values] of Object.entries(ALLOWED)) if (values.includes(l[k])) out[k] = l[k];
  out.glasses = !!l.glasses; out.chain = !!l.chain;
  if (!HAIRSTYLES[out.gender][out.hairStyle]) out.hairStyle = out.gender === 'f' ? 'longs' : 'courts';
  if (out.gender === 'f') out.beard = 'aucune';
  if (out.gender === 'm' && out.bottom === 'jupe') out.bottom = 'jean';
  // Compatibilité avec les anciens profils CIVORA.
  out.tenue = out.gender === 'm' && Object.hasOwn(TENUES,l.tenue) ? l.tenue : 'classique';
  out.sheet = Object.hasOwn(styles,l.sheet) && styles[l.sheet][0]===out.gender ? l.sheet : '';
  if(out.sheet)out.tenue='classique';
  out.coupe = Object.hasOwn(COUPES,l.coupe) ? l.coupe : 'chauve';
  if (l.tenue === 'bomber') { out.top = 'hoodie'; out.topColor = 'noir'; }
  if (l.tenue === 'cuir') { out.top = 'veste'; out.topColor = 'noir'; }
  if (l.tenue === 'torse') { out.top = 'debardeur'; out.topColor = 'beige'; }
  return out;
}

