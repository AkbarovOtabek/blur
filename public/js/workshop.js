import { TRACKS } from '/shared/track.js';
import { CARS } from '/shared/physics.js';
import { stages, unlocked, award, setup, tuned, kits } from '/shared/series.js';

const $ = s => document.querySelector(s);
const panel = $('#garagePanel'), content = $('#garageContent');
const make = (tag,text,cls='') => {
  const el=document.createElement(tag); el.className=cls; el.textContent=text; return el;
};
function read(key, fallback) {
  try {return JSON.parse(localStorage[key]) ?? fallback;} catch {return fallback;}
}
export const tuneFor = car => setup(read('rzSetup.'+car,{}));
const medal = ['','Золото','Серебро','Бронза'];
const key = name => 'rzSeries.'+name.trim().toLowerCase();
function progress(name) {
  const scores = read(key(name),[]);
  return Array.isArray(scores) ? scores : [];
}
export function workshop(player, send,solo) {
  const best=progress(player.name), next=unlocked(best);
  $('#careerBtn').textContent='Карьера · '+next+'/8';
  $('#careerBtn').onclick=()=>{
    panel.className='';
    content.replaceChildren(make('h2','Карьера · '+next+'/8'),
      make('p',solo ? next===8 ? 'Кубок завоёван! Улучшай медали на любом этапе.' :
        'Выбери этап для старта. Выполни цель, чтобы открыть следующую трассу.' :
        'Карьера доступна одному игроку. Для старта останься в лобби один.'));
    for (const s of stages) {
      const b=make('button','','stage'+(s.id===next?' on':''));
      const label=make('span',TRACKS[s.cfg.track].name+(s.cfg.rev?' ↶':''));
      label.append(make('small',(s.cfg.mode==='race'?'Гонка':'Без оружия')+' · кругов '+s.cfg.laps+' · ботов '+s.cfg.bots+' · '+(s.goal===1?'победа':'топ-'+s.goal)));
      b.append(make('strong','0'+(s.id+1)),label,make('em',s.id>next?'Закрыто':medal[best[s.id]] || 'На старт'));
      b.disabled=!solo || s.id>next;
      b.onclick=()=>{ panel.close(); send({t:'start',stage:s.id}); };
      content.append(b);
    }
    panel.showModal();
  };
  $('#tuneBtn').onclick=()=>{
    const car=player.car, t=tuneFor(car);
    panel.className='tuning';
    content.replaceChildren(make('h2','Тюнинг · '+CARS[car].name));
    const stats=make('p','');
    const update=()=>{
      const c=tuned(CARS[car],t);
      stats.textContent=Math.round(c.vmax*3.6)+' км/ч · разгон '+c.acc.toFixed(1)+' м/с² · хват '+c.lat.toFixed(1)+' м/с²';
    };
    function choices(field,title,values) {
      const row=make('div','','choices');
      content.append(make('h3',title),row);
      for (const [id,label] of Object.entries(values)) {
        const b=make('button',label,t[field]===id?'on':'');
        b.onclick=()=>{
          t[field]=id;
          for (const el of row.children) el.classList.toggle('on',el===b);
          localStorage['rzSetup.'+car]=JSON.stringify(t);
          update(); send({t:'profile',tune:t});
        };
        row.append(b);
      }
    }
    choices('kit','Настройка шасси и двигателя',Object.fromEntries(Object.entries(kits).map(([id,k])=>[id,k[0]])));
    content.append(stats); update();
    choices('finish','Покрытие',{metal:'Металлик',matte:'Матовое',pearl:'Перламутр'});
    choices('rims','Диски',{silver:'Серебро',gold:'Золото',carbon:'Графит'});
    const close=make('button','Готово','go'); close.onclick=()=>panel.close();
    content.append(make('p','Изменения сохраняются сразу для выбранной модели.'),close);
    panel.showModal();
  };
}
export function report(r,rows,me,auto,send) {
  const next=$('#again');
  next.hidden=true;
  const summary=$('#summary');
  summary.textContent='';
  if (!r?.me) return;
  const s=stages[r.m.stage];
  if (s) {
    const best=progress(r.me.name);
    const passed=award(best,s.id,rows,me);
    if (!auto) localStorage[key(r.me.name)]=JSON.stringify(best);
    const place=rows.findIndex(p=>p.id===me)+1;
    const target=passed && !auto ? stages[s.id+1] : null;
    next.hidden=false;
    next.textContent=target ? 'Дальше · '+TRACKS[target.cfg.track].name : 'Повторить этап';
    next.onclick=()=>{
      send({t:'tolobby'});
      send({t:'start',stage:target?.id ?? s.id});
    };
    summary.textContent=s.name+' · '+(passed ? medal[place]+' · '+(unlocked(best)===8?'Кубок завоёван!':'Этап пройден'):'Цель не выполнена · нужно место не ниже '+s.goal)+(auto?' · демо':'')+'\n';
  }
  summary.textContent+='Максимум '+Math.round(r.peak)+' км/ч · занос '+r.skid.toFixed(1)+' с · в воздухе '+r.flight.toFixed(1)+' с';
}
