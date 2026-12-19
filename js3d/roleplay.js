export const CARE_MS=4000;
export function nearBed(room,x,y,ward){
  return room==='ward' && [4,8,12].some(dx=>Math.hypot(x-ward.ox-dx,y-ward.oz-4)<2.6);
}
export function canFinish(start,now,x,y){
  return !!start && now-start.time>=CARE_MS && now-start.time<15000 &&
    Math.hypot(x-start.x,y-start.y)<.2;
}
export function localLine(name,text){
  const match=/^\/(me|do)\s+(.+)$/i.exec(text);
  if(!match)return [name,text,'talk'];
  return match[1].toLowerCase()==='me'?['✦ '+name,match[2],'express']:['Scène · '+name,match[2],null];
}
