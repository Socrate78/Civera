// Données partagées des aménagements, testables sans WebGL.
export const HEIGHT = { lit: 1.55, canape: 1.25, fauteuil: 1.25, comptoir: 2.1, tabouret: .95, table_chaises: 1.6, table_basse: .75, tv: 1.45,
  jukebox: 1.95, arcade2: 2.25, billard: 1.35, armoire: 2.35, bibliotheque: 2.45, lampadaire_int: 2.05, plante_int: 1.55, tapis_salon: .7 };

export const LAYOUT = {
  donsbar: { floor: 'damier', rep: 2, wall: 'mur_brique', door: 'mur_brique_porte', windows: [],
    items: [['comptoir', 9.9, 3.6], ['jukebox', 6.0, 1.2], ['arcade2', 7.6, 1.15], ['billard', 6.2, 6.1], ['table_chaises', 2.9, 7.4],
      ['tabouret', 9.6, 5.0], ['tabouret', 8.5, 5.0], ['plante_int', 1.0, 3.2], ['lampadaire_int', 7.9, 7.8], ['fauteuil', 9.6, 7.7]] },
  pawnshop: { floor: 'parquet', rep: 2, wall: 'mur_brique', door: 'mur_brique_porte', windows: [],
    items: [['comptoir', 8.6, 2.0], ['armoire', 1.0, 1.0], ['bibliotheque', 1.0, 5.8], ['table_chaises', 5.0, 6.2], ['fauteuil', 8.0, 6.6], ['plante_int', 8.5, 1.2]] },
  barber_men: { floor: 'parquet', rep: 2, wall: 'mur_brique', door: 'mur_brique_porte', windows: [],
    items: [['comptoir', 8.6, 2.0], ['fauteuil', 3.0, 3.2], ['fauteuil', 6.0, 3.2], ['armoire', 1.0, 6.2], ['plante_int', 8.5, 6.5]] },
  barber_women: { floor: 'parquet', rep: 2, wall: 'mur_appart', door: 'mur_porte', windows: [],
    items: [['comptoir', 8.6, 2.0], ['fauteuil', 3.0, 3.2], ['fauteuil', 6.0, 3.2], ['armoire', 1.0, 6.2], ['plante_int', 8.5, 6.5]] },
  clothing_store: { floor: 'damier', rep: 2, wall: 'mur_appart', door: 'mur_porte', windows: [],
    items: [['comptoir', 8.6, 2.0], ['armoire', 1.0, 1.0], ['armoire', 1.0, 5.8], ['table_chaises', 5.0, 6.2], ['plante_int', 8.5, 6.5]] },
  miami_club: { floor: 'damier', rep: 2, wall: 'mur_brique', door: 'mur_brique_porte', windows: [],
    items: [['comptoir', 12.8, 2.2], ['jukebox', 2.0, 1.4], ['arcade2', 4.0, 1.4], ['arcade2', 6.0, 1.4], ['billard', 3.2, 6.0], ['table_chaises', 8.0, 7.0], ['tabouret', 12.0, 4.0], ['tabouret', 11.0, 4.0], ['fauteuil', 10.0, 8.4], ['lampadaire_int', 1.2, 8.4], ['plante_int', 12.4, 8.0]] },
  vice_hotel: { floor: 'parquet', rep: 2, wall: 'mur_appart', door: 'mur_porte', windows: [['x', 4], ['z', 4]],
    items: [['comptoir', 12.8, 2.4], ['fauteuil', 3.0, 3.0], ['fauteuil', 5.2, 3.0], ['table_basse', 4.2, 3.2], ['plante_int', 1.0, 2.0], ['plante_int', 12.0, 8.8], ['lampadaire_int', 2.0, 9.0], ['table_chaises', 8.0, 8.5]] },
  motel: { floor: 'parquet', rep: 2, wall: 'mur_brique', door: 'mur_brique_porte', windows: [['x', 4], ['z', 4]],
    items: [['lit', 3.0, 3.0], ['lit', 9.0, 3.0], ['tv', 6.0, 8.8], ['table_basse', 6.0, 7.0], ['fauteuil', 10.5, 8.5], ['armoire', 1.0, 8.5], ['plante_int', 12.0, 2.0], ['lampadaire_int', 1.2, 2.0]] },
  hospital: { floor:'damier', rep:4, wall:'mur_appart', door:'mur_porte', windows:[['x',4],['x',8],['z',4]],
    items:[['comptoir',10,3],['armoire',11,1.5],['plante_int',5,1.8],['fauteuil',4,7],['fauteuil',6,7],['lit',11,8],['lampadaire_int',8,8]] },
  catalog_police: { floor:'damier', rep:2, wall:'mur_brique', door:'mur_brique_porte', windows:[['x',4],['x',8]],
    items:[['comptoir',8.5,2.4],['armoire',11.4,1.2],['bibliotheque',11.4,4.2],['table_chaises',9.0,6.6],['fauteuil',3.3,7.8],['fauteuil',5.1,7.8],['plante_int',11.2,9.0],['lampadaire_int',1.2,9.2]] },
  catalog_garage: { floor:'damier', rep:3, wall:'mur_brique', door:'mur_brique_porte', windows:[['x',4],['x',8]],
    items:[['comptoir',12.6,2.2],['armoire',12.6,5.5],['tabouret',11.8,3.8],['lampadaire_int',1.2,10.5]],
    kitItems:[['pickup',5.8,6.2,1.8],['pneus',10.8,7.2,0.9],['caisses2',12.4,10.4,1.2],['baril2',2.2,9.2,1.2],['benne',4.4,10.5,1.4]] },
  catalog_diner: { floor:'damier', rep:2, wall:'mur_appart', door:'mur_porte', windows:[['x',4],['x',8],['z',4]],
    items:[['comptoir',10.8,2.8],['tabouret',9.4,4.0],['tabouret',10.6,4.0],['jukebox',3.7,1.5],['table_chaises',4.8,5.5],['table_chaises',8.2,7.8],['table_chaises',4.7,8.7],['plante_int',11.5,9.3]] },
  gym: { floor: 'damier', rep: 3, wall: 'mur_brique', door: 'mur_brique_porte', windows: [['x', 4]],
    items: [['comptoir', 12.5, 2.0], ['tabouret', 2.0, 8.8], ['tabouret', 4.0, 8.8], ['tabouret', 6.0, 8.8], ['table_chaises', 8.8, 8.0], ['armoire', 1.0, 1.0], ['lampadaire_int', 12.0, 9.5]] },
  appart: { floor: 'parquet', rep: 2, wall: 'mur_appart', door: 'mur_porte', windows: [['x', 1], ['z', 2]],
    items: [['tapis_salon', 5.6, 5.4], ['lit', 2.9, 3.0], ['armoire', 4.6, 1.0], ['bibliotheque', 1.0, 6.2], ['canape', 7.9, 5.6],
      ['table_basse', 5.2, 5.0], ['tv', 4.2, 6.9], ['fauteuil', 7.8, 2.6], ['plante_int', 7.9, 1.0], ['lampadaire_int', 1.0, 4.4]] }
};

