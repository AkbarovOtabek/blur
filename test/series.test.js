import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { CARS } from '../shared/physics.js';
import { stages, unlocked, award, setup, tuned } from '../shared/series.js';

test('карьера открывает этапы по порядку, сохраняет лучший результат и требует финиша',()=>{
  const best=[];
  const finish=place=>Array.from({length:place},(_,i)=>({id:place-i,time:55+i}));
  assert.equal(unlocked(best),0);
  assert.equal(award(best,2,finish(1),1),false);
  assert.equal(award(best,0,[{id:1,time:0}],1),false);
  for(const s of stages) {
    assert.equal(award(best,s.id,finish(s.goal+1),1),false);
    assert.equal(unlocked(best),s.id);
    assert.equal(award(best,s.id,finish(s.goal),1),true);
    assert.equal(unlocked(best),s.id+1);
  }
  award(best,0,finish(1),1); award(best,0,finish(3),1);
  assert.equal(best[0],1);
  assert.equal(unlocked(best),8);
});
test('карьера запускается в одиночку, сохраняет настройки обычной гонки',()=>{
  const g=new Game(()=>{},()=>{}), id=g.join({name:'Тест'}), friend=g.join({});
  g.message(id,{t:'start',stage:0}); assert.equal(g.state,'lobby');
  g.leave(friend);
  const initial={...g.cfg};
  for(const s of stages) {
    g.message(id,{t:'start',stage:s.id});
    const info=g.raceInfo();
    assert.equal(info.stage,s.id);
    assert.equal(info.track,s.cfg.track);
    assert.equal(info.mode,s.cfg.mode);
    assert.equal(info.rev,s.cfg.rev);
    assert.equal(info.laps,s.cfg.laps);
    assert.equal(g.level,s.cfg.level);
    assert.equal(info.cars.length,1+s.cfg.bots);
    g.toLobby();
    assert.deepEqual(g.cfg,initial);
  }
  g.start();
  assert.equal(g.raceInfo().stage,undefined);
});
test('настройки дают компромисс и передаются соперникам',()=>{
  const base=CARS.vector, t=setup({kit:'sprint',rims:'gold',finish:'pearl'});
  assert.deepEqual(setup({kit:'__proto__',rims:'x'}),setup());
  const car=tuned(base,t);
  assert.ok(car.acc>base.acc && car.vmax<base.vmax);
  const g=new Game(()=>{},()=>{}), id=g.join({tune:t});
  g.start();
  assert.deepEqual(g.raceInfo().cars.find(c=>c.id===id).tune,t);
});
test('столкновения учитывают порог, повторный контакт, щит и восстановление',()=>{
  const g=new Game(()=>{},()=>{}), id=g.join({});
  g.start(); g.state='race'; g.now=10;
  const c=g.cars.find(c=>c.id===id), hit=force=>g.message(id,{t:'impact',force,r:0});
  hit(10); assert.equal(c.hp,c.spec.hp);
  hit(42); const left=c.hp; assert.ok(left<c.spec.hp);
  hit(42); assert.equal(c.hp,left);
  g.now+=1; c.dome=14; hit(40); assert.equal(c.hp,left);
  g.now=16; hit(42); assert.ok(c.hp<left);
  c.slots=['repair']; g.use(c,0); assert.equal(c.hp,c.spec.hp);
});
