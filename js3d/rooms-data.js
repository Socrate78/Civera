import {properties} from './housing.js';
// Intérieurs accessibles. Les pièces sont isolées au sud de la ville dans la grille de navigation.
export const ROOMS = {
  donsbar: { name: 'The Don’s Bar', ox: 160, oz: 4, w: 10, d: 8, door: { x: 8, y: 27 }, exit: { x: 161, y: 4 } },
  appart: { name: 'Appartement', ox: 176, oz: 4, w: 8, d: 7, door: { x: 3, y: 27 }, exit: { x: 181, y: 4 } },
  pawnshop: { name: 'Pawn Shop', ox: 160, oz: 24, w: 10, d: 8, door: { x: 17, y: 27 }, exit: { x: 161, y: 24 } },
  barber_men: { name: 'Barber Club · Homme', ox: 176, oz: 24, w: 10, d: 8, door: { x: 42, y: 94 }, exit: { x: 177, y: 24 } },
  barber_women: { name: 'Salon Élégance · Femme', ox: 160, oz: 44, w: 10, d: 8, door: { x: 84, y: 94 }, exit: { x: 161, y: 44 } },
  clothing_store: { name: 'Vice Fashion · Boutique', ox: 176, oz: 44, w: 10, d: 8, door: { x: 124, y: 94 }, exit: { x: 177, y: 44 } },
  miami_club: { name: 'Miami Club · Nightlife', ox: 160, oz: 64, w: 14, d: 10, door: { x: 47, y: 27 }, exit: { x: 161, y: 64 } },
  vice_hotel: { name: 'Vice Hotel · Réception', ox: 176, oz: 64, w: 14, d: 12, door: { x: 40, y: 27 }, exit: { x: 177, y: 64 } },
  motel: { name: 'Sunset Motel · Réception', ox: 160, oz: 88, w: 14, d: 12, door: { x: 28, y: 13 }, exit: { x: 161, y: 88 } },
  ward: {name:'Vice Medical · Unité de soins',parent:'hospital',ox:686,oz:300,w:14,d:12,door:{x:201,y:11},exit:{x:687,y:300}},
  hospital: { name: 'Hôpital · Vice Medical', ox: 200, oz: 4, w: 12, d: 10, door: { x: 53, y: 94 }, exit: { x: 201, y: 4 } },
  catalog_police: { name: 'Commissariat · Accueil', ox: 686, oz: 20, w: 12, d: 10, door: { x: 42, y: 156 }, exit: { x: 687, y: 20 } },
  catalog_garage: { name: 'Garage · Atelier automobile', ox: 686, oz: 40, w: 14, d: 12, door: { x: 81, y: 156 }, exit: { x: 687, y: 40 } },
  catalog_diner: { name: 'Burger Diner · Restaurant', ox: 686, oz: 60, w: 12, d: 10, door: { x: 91, y: 171 }, exit: { x: 687, y: 60 } },
  catalog_brick: { name:'Résidence en briques · Appartement',ox:686,oz:80,w:12,d:10,door:{x:5,y:156},exit:{x:687,y:80} },
  catalog_bar: { name:'The Don’s Bar · Salon privé',ox:686,oz:100,w:12,d:10,door:{x:15,y:171},exit:{x:687,y:100} },
  catalog_pawn: { name:'Prêteur sur gages · Boutique',ox:686,oz:120,w:12,d:10,door:{x:51,y:171},exit:{x:687,y:120} },
  catalog_hotel: { name:'Hôtel Art déco · Suite',ox:686,oz:140,w:14,d:12,door:{x:122,y:156},exit:{x:687,y:140} },
  catalog_club: { name:'Club Notte · Piste de danse',ox:686,oz:160,w:14,d:12,door:{x:131,y:171},exit:{x:687,y:160} },
  catalog_motel: { name:'Miami Motel · Chambre',ox:686,oz:180,w:12,d:10,door:{x:152,y:156},exit:{x:687,y:180} },
  catalog_villa: { name:'Villa côtière · Salon',ox:686,oz:200,w:14,d:12,door:{x:164,y:171},exit:{x:687,y:200} },
  miami_rooftop: { name:'Miami Club · Rooftop',parent:'miami_club',openAir:true,ox:686,oz:220,w:14,d:12,door:{x:168,y:67},exit:{x:687,y:220} },
  coral_suite: {name:'Coraux · Villa Art déco',ox:686,oz:240,w:14,d:12,door:{x:102,y:23},exit:{x:687,y:240}},
  coral_bungalow: {name:'Coraux · Bungalow du lagon',ox:686,oz:260,w:10,d:8,door:{x:124,y:24},exit:{x:687,y:260}},
  coral_tiki: {name:'Coraux · Terrasse Tiki',openAir:true,ox:686,oz:280,w:12,d:10,door:{x:127,y:35},exit:{x:687,y:280}},
  gym: { name: 'Vice Fitness · Salle de sport', ox: 176, oz: 88, w: 14, d: 12, door: { x: 151, y: 114 }, exit: { x: 177, y: 88 } }
};
export const ROOM_MIN_X = 160;
export function roomAt(x, y) {
  for (const [id, r] of Object.entries(ROOMS)) if (x >= r.ox && x < r.ox + r.w && y >= r.oz && y < r.oz + r.d) return id;
  return null;
}

export const GYM_STATIONS = [
  {mode:'bench',x:181.5,y:92.5,label:'Développé couché'},
  {mode:'lift',x:179.5,y:94.5,label:'Haltères'},
  {mode:'lift',x:183.5,y:94.5,label:'Haltères'},
  {mode:'lift',x:186.5,y:93.5,label:'Haltères'},
  {mode:'cardio',x:179.5,y:90.5,label:'Tapis de course'},
  {mode:'cardio',x:181.5,y:90.5,label:'Tapis de course'},
  {mode:'squat',x:184.5,y:91.5,label:'Squats'},
  {mode:'squat',x:186.5,y:91.5,label:'Squats'}
];


for(const [id,h] of Object.entries(properties)){
 const lobby=ROOMS[h.parent];
 ROOMS[id]={name:h.name,parent:h.parent,private:true,ox:686,oz:h.floor,w:14,d:12,
   door:{x:lobby.ox+2,y:lobby.oz+5},exit:{x:687,y:h.floor}};
}
