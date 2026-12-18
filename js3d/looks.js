// Apparences disponibles (partagé client / serveur).
// « classique » : les deux persos des premières planches. Les autres : corps de base habillé
// (planche « Personnalisation modulaire » : 10 cadres debout / marche de face / marche de dos / assis).
export const TENUES = { classique: 'Classique', bomber: 'Bomber + cargo', cuir: 'Cuir + baggy', torse: 'Torse nu + baggy' };
export const COUPES = { chauve: 'Rasé', afro: 'Afro dégradé' };
export function cleanAvatar(l) {
  const g = l && l.gender === 'f' ? 'f' : 'm';
  const out = { gender: g, tenue: 'classique', coupe: 'chauve' };
  if (g === 'm' && l && TENUES[l.tenue]) out.tenue = l.tenue;
  if (out.tenue !== 'classique' && l && COUPES[l.coupe]) out.coupe = l.coupe;
  return out;
}
