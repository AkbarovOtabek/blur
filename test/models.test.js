import test from 'node:test';
import assert from 'node:assert/strict';
import { CARS } from '../shared/physics.js';
import { buildModel, isCustom } from '../public/js/models.js';
import { Game } from '../server/game.js';

for (const id of ['phantom','rally','mirage']) test('Геометрия и выбор машины · '+id,()=>{
  assert.ok(isCustom(id) && CARS[id]);
  const car=buildModel(id);
  const roles=car.body.meshes.map(m=>m.role);
  for(const role of ['paint','glass','led','tail','badge','grille']) assert.ok(roles.includes(role));
  for(const {geo} of [...car.body.meshes,...car.wheelFL.meshes]){
    for (const attr of ['position','normal','uv']) assert.ok(geo.attributes[attr].array.every(Number.isFinite));
    geo.computeBoundingSphere();
    assert.ok(geo.boundingSphere.radius>0 && geo.boundingSphere.radius<3);
  }
  for(const key of ['FL','FR','RL','RR']){
    const w=car['wheel'+key];
    assert.equal(w.pos.y,car.r);
    assert.equal(Math.sign(w.pos.z), key[0]==='F'?1:-1);
  }
  const g=new Game(()=>{},()=>{}), player=g.join({car:id,tune:{rims:'gold'}});
  g.start();
  const selected=g.raceInfo().cars.find(c=>c.id===player);
  assert.equal(selected.car,id);
  assert.equal(selected.tune.rims,'gold');
});
