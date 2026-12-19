// Planches de dix poses complètes. Ne pas superposer des corps de tailles différentes.
export const styles={
 waves:['f','Ondulations'],bob:['f','Carré'],hood:['f','Sweat marine'],crop:['f','Crop blanc'],
 sweat:['m','Sweat marine'],tank:['m','Débardeur'],
 braids:['f','Tresses','barber_women',85],buns:['f','Double chignon','barber_women',70],
 jacket:['m','Bomber olive','clothing_store',100],biker:['m','Veste cuir','clothing_store',135],
 olive:['f','Bomber olive','clothing_store',100],leather:['f','Veste cuir','clothing_store',135]
};
export const frameIndex=p=>p==='chaise'?9:/^face[1-4]$/.test(p)?Number(p[4]):/^dos[1-4]$/.test(p)?4+Number(p[3]):0;
