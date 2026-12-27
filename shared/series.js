export const stages = [
  ['port',   'С места',       'clean', 1, 3, 'easy',   3],
  ['coast',  'Линия прибоя',  'race',  1, 4, 'easy',   3],
  ['canyon', 'Пыльный след',  'clean', 2, 4, 'easy',   2],
  ['pulse',  'После заката',  'race',  2, 5, 'normal', 3],
  ['plant',  'Стальной круг', 'race',  2, 6, 'normal', 3, true],
  ['north',  'На льду',       'clean', 2, 5, 'normal', 2],
  ['city',   'Высокий риск',  'race',  2, 6, 'normal', 2, true],
  ['summit', 'Вершина',       'race',  3, 7, 'normal', 1],
].map(([track,name,mode,laps,bots,level,goal,rev=false],id) =>
  ({id,name,goal,cfg:{track,mode,laps,bots,level,rev}}));

export function unlocked(bests) {
  const i = stages.findIndex(s => !(bests[s.id] > 0 && bests[s.id] <= s.goal));
  return i < 0 ? stages.length : i;
}
export function award(bests,id,rows,me) {
  const i = rows.findIndex(r => r.id === me);
  if (!stages[id] || id > unlocked(bests) || i < 0 || !rows[i].time) return false;
  bests[id] = Math.min(bests[id] || Infinity,i+1);
  return i+1 <= stages[id].goal;
}

export const kits = {
  stock: ['Стандарт',1,1,1],
  sprint: ['Спринт',.97,1.13,1],
  track: ['Повороты',.96,.98,1.09],
  speed: ['Скорость',1.055,.91,.96],
};
export function setup(t) {
  return {kit:Object.hasOwn(kits,t?.kit) ? t.kit : 'stock',
    finish:['metal','matte','pearl'].includes(t?.finish) ? t.finish : 'metal',
    rims:['silver','gold','carbon'].includes(t?.rims) ? t.rims : 'silver'};
}
export function tuned(car,t) {
  const [,speed,acc,grip] = kits[setup(t).kit];
  return {...car,vmax:car.vmax*speed,acc:car.acc*acc,lat:car.lat*grip};
}
