export const properties={
 starter:{name:'Sunset Motel · Ma chambre',price:0,parent:'motel',floor:320},
 loft:{name:'Résidence · Loft en briques',price:1000,parent:'catalog_brick',floor:340},
 sky:{name:'Vice Hotel · Penthouse',price:3250,parent:'vice_hotel',floor:360}
};
export const keysFor=a=>Object.keys(properties).filter(k=>k==='starter'||(Array.isArray(a)&&a.includes(k)));
export function buy(state,id){
 if(!Object.hasOwn(properties,id)||state.homes.includes(id)||!Number.isFinite(state.cash)||state.cash<properties[id].price)return false;
 state.cash-=properties[id].price;state.homes.push(id);return true;
}
export function atLift(room,x,y,r){
 return room===r.parent&&Math.hypot(x-r.door.x-.5,y-r.door.y-.5)<2.2;
}
