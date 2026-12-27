import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Размеры в метрах. Продольные профили идут от заднего бампера к носу.
// cabin: начало остекления, края крыши, основание лобового, высота, полуширина крыши.
const designs = {
  phantom:{ L:2.31, axle:1.36, radius:.353, floor:.142,
    width:[.91,1.006,1.025,.961,.948,.966,1,.978,.856],
    belt:[.914,.968,.97,.921,.886,.882,.874,.826,.682],
    cabin:[-1.78,-.72,.13,1.08,1.345,.608] },
  rally:{ L:2.22, axle:1.31, radius:.342, floor:.19,
    width:[.873,.938,.977,.929,.918,.943,.98,.948,.869],
    belt:[.991,1.014,1.006,.998,.984,.955,.949,.921,.813],
    cabin:[-1.57,-.9,.32,1.22,1.515,.704] },
  mirage:{ L:2.265, axle:1.35, radius:.354, floor:.115,
    width:[.948,1.044,1.06,.984,.933,.956,1.025,.991,.886],
    belt:[.83,.901,.917,.877,.808,.802,.846,.785,.586],
    cabin:[-1.52,-.49,.32,1.47,1.213,.576] }
};
export const isCustom = key => Object.hasOwn(designs,key);
const V=(...a)=>new T.Vector3(...a);
const mix=T.MathUtils.lerp;
function sample(a,t) {
  const u=T.MathUtils.clamp(t,0,1)*(a.length-1), i=Math.min(a.length-2,Math.floor(u)), f=u-i;
  const b=a[i], c=a[i+1], m=(c-(a[i-1]??b))*.5, n=((a[i+2]??c)-b)*.5;
  return b+f*(m+f*(3*(c-b)-2*m-n+f*(2*(b-c)+m+n)));
}

// Параметрические панели с общими нормалями внутри каждой поверхности.
function patch(nx,ny,point,flip=false) {
  const pos=[],uv=[],idx=[];
  for(let j=0;j<=ny;j++) for(let i=0;i<=nx;i++){
    const u=i/nx,v=j/ny, k=j*(nx+1)+i, l=k+nx+1;
    pos.push(...point(u,v)); uv.push(u,v);
    if(i<nx && j<ny) idx.push(...(flip?[k,l,k+1,l,l+1,k+1]:[k,k+1,l,l,k+1,l+1]));
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function batch() {
  const bins={};
  return {
    add(role,g){(bins[role]??=[]).push(g.index?g.toNonIndexed():g);},
    finish(){return Object.entries(bins).map(([role,geos])=>({role,geo:mergeGeometries(geos)}));}
  };
}

function wheels(kind,r) {
  const {add,finish}=batch(), w=.142, inner=r*(kind==='rally'?.69:.775);
  const shape=[[0,-w],[inner,-w],[r*.92,-w],[r*.977,-w*.9],[r,-w*.72],[r,-.045],
    [r-.006,-.04],[r-.006,-.032],[r,-.027],[r,.027],[r-.006,.032],[r-.006,.04],
    [r,.045],[r,w*.72],[r*.977,w*.9],[r*.92,w],[inner,w],[inner-.006,w-.036],[0,w-.036]];
  add('tyre',new T.LatheGeometry(shape.map(p=>new T.Vector2(...p)),48).rotateZ(Math.PI/2));
  for(const side of [-1,1]){
    const x=w*side;
    const rotor=(rad,thick,off)=>new T.CylinderGeometry(rad,rad,thick,36).rotateZ(Math.PI/2).translate(x+side*off,0,0);
    add('rotor',rotor(inner*.85,.012,-.021));
    add('rim',rotor(.059,.038,.002));
    add('black',rotor(.032,.004,.023));
    add('rim',new T.TorusGeometry(inner,.014,6,44).rotateY(Math.PI/2).translate(x,0,0));
    const n=kind==='rally'?12:kind==='phantom'?5:7;
    for(let i=0;i<n;i++) {
      const a=i*Math.PI*2/n;
      for(const q of kind==='rally'?[0]:[-1,1]) {
        const spoke=new T.BoxGeometry(.025,inner-.023,kind==='rally'?.026:.019);
        spoke.rotateX(q*.195).rotateZ(-side*.066).translate(x,inner*.537,0).rotateX(a);
        add('rim',spoke);
      }
    }
  }
  return finish();
}

export function buildModel(kind) {
  const {L,axle,radius:r,floor,width,belt,cabin}=designs[kind];
  const gt=kind==='phantom', rally=kind==='rally', exotic=kind==='mirage';
  const {add,finish}=batch();
  const box=(role,p,size,rad=.015,tilt=0)=>{
    const shape=size[0]>.5 && Math.abs(p[2])>L-.48
      ? new T.BoxGeometry(...size,36,3,2)
      : new RoundedBoxGeometry(...size,2,rad);
    add(role,shape.rotateX(tilt).translate(...p));
  };
  const line=(role,pts,rad,steps=16)=>add(role,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>V(...p))),steps,rad,6));
  const W=z=>sample(width,.5+z/(2*L)), H=z=>sample(belt,.5+z/(2*L));
  const zAt=t=>L*(2*t-1);
  const sill=z=>{
    const d=Math.abs(Math.abs(z)-axle), R=r+.041;
    return d<R ? r+Math.sqrt(R*R-d*d) : mix(r,floor,T.MathUtils.smoothstep(d,R,R+.045));
  };
  // Верхняя часть крыльев приподнимается над арками, пояс уходит внутрь у порога.
  const shoulder=(z,x)=>H(z)+.027*(1-x*x)+.044*Math.exp(-(((Math.abs(x)-.81)*7)**2))*Math.exp(-(((Math.abs(z)-axle)*1.6)**2));
  const section=[.944,.952,.969,.968,.999,1,.994,.963,.90];
  const levels=[0,.08,.19,.38,.63,.77,.89,.97,1];
  const sidePoint=(s,z,v)=>[s*W(z)*sample(section,v),mix(sill(z),shoulder(z,.9),sample(levels,v)),z];
  const crown=(u,z)=>[W(z)*u,shoulder(z,u),z];
  add('paint',patch(32,56,(u,v)=>crown((2*u-1)*.9,zAt(v)),true));
  box('black',[0,floor+.025,0],[1.49,.09,2*L-.09],.04);
  for(const s of [-1,1]){
    add('paint',patch(180,16,(u,v)=>sidePoint(s,zAt(u),v),s>0));
    add('black',patch(180,1,(u,v)=>{
      const [x,y,z]=sidePoint(s,zAt(u),0);return [x-s*v*.32,y+.008,z];
    },s<0));
    for(const a of [-axle,axle]){
      const arch=Array.from({length:25},(_,i)=>{
        const z=a+(r+.043)*Math.cos(Math.PI*i/24);
        return [s*W(z)*.983,r+(r+.042)*Math.sin(Math.PI*i/24),z];
      });
      line(rally?'black':'paint',arch,rally?.026:.018,32);
    }
    box('black',[s*.895,floor+.018,0],[.13,.085,1.84],.026);
    line('paint',[[s*.94,floor+.04,-.86],[s*.93,floor+.07,0],[s*.947,floor+.13,.84]],.028);
    // Стыки дверей, ручки и боковые воздухозаборники.
    for(const z of rally?[-.83,-.12,.844]:[-.74,.83]) {
      line('seam',Array.from({length:9},(_,i)=>sidePoint(s,z-.048*Math.sin(i*.41),.13+i*.103)),.006);
    }
    for(const z of rally?[-.69,.04]:[-.54]) box('chrome',sidePoint(s,z,.72),[.031,.025,.168]);
    if(exotic) add('grille',patch(12,6,(u,v)=>{
      const z=-.87+u*(.16+v*.35),p=sidePoint(s,z,.18+.49*v);
      return [p[0]+s*.013,p[1],z];
    },s>0));
  }

  // Панорамное остекление и отдельные стойки.
  const [back,roofBack,roofFront,front,top,half]=cabin;
  const knots=[back,roofBack,roofFront,front];
  const heights=[H(back)+.017,top-.038,top-.048,H(front)+.01];
  const widths=[W(back)*.846,half,half,W(front)*.823];
  function roof(x,t){
    const z=sample(knots,t);
    return [x*sample(widths,t),sample(heights,t)+.037*(1-x*x),z];
  }
  const pane=(role,t1,t2,limit)=>add(role,patch(20,12,(u,v)=>roof((u*2-1)*limit,mix(t1,t2,v)),true));
  pane('glass',0,1/3,.92); pane(exotic?'black':'paint',1/3,2/3,1); pane('glass',2/3,1,.95);
  for(const s of [-1,1]){
    for(const [t1,t2,frac] of [[0,1/3,.92],[2/3,1,.95]])
      add('paint',patch(3,12,(u,v)=>roof(s*mix(frac,1,u),mix(t1,t2,v)),s>0));
    const window=(t,v)=>{
      const [x,y,z]=roof(s,t),base=sidePoint(s,z,1);
      return [mix(base[0],x,v),mix(base[1]-.017,y,v),z];
    };
    for(const [start,end,role] of [[0,rally?.19:.245,'paint'],[rally?.19:.245,.49,'glass'],
      [.49,.52,'black'],[.52,.935,'glass'],[.935,1,'paint']])
      add(role,patch(14,5,(u,v)=>window(mix(start,end,u),v),s>0));
    const trim=fn=>Array.from({length:21},(_,i)=>fn(i/20));
    line('paint',trim(t=>roof(s,t)),.026,32);
    line('seam',trim(t=>window(t,.06)),.013,32);
    line('black',trim(t=>window(t,.92)),.015,32);
    const mz=roof(1,.77)[2],my=H(mz)+.086;
    line('black',[[s*.79,my-.054,mz],[s*.935,my,mz],[s*1.065,my+.023,mz]],.031);
    box('paint',[s*1.037,my+.044,mz],[.219,.113,.155],.051);
    box('glass',[s*1.04,my+.045,mz-.073],[.163,.079,.022],.01);
    // Рельеф капота и щели вентиляции.
    const hood=trim(t=>crown(s*mix(.61,.37,t),mix(front,L-.08,t)));
    line('seam',hood,.006,24);
    if(!rally) for(let i=0;i<3;i++){
      const z=front+.13+i*.064;
      box('grille',[s*.339,H(z)+.027,z],[.226,.021,.038],.008);
    }
  }
  if(rally) {
    box('paint',[0,H(1.55)+.05,1.55],[.678,.106,.39],.045,-.08);
    box('grille',[0,H(1.55)+.053,1.747],[.55,.058,.028],.009);
  }
  // Поперечное сечение бампера повторяет боковины.
  for(const dir of [-1,1]){
    const z=dir*L;
    add('paint',patch(32,16,(u,v)=>{
      const x=2*u-1, p=sidePoint(1,z,v);
      return [x*p[0],p[1]+(shoulder(z,.9*x)-shoulder(z,.9))*v,z];
    },dir<0));
    box('black',[0,floor+.025,z],[W(z)*1.924,.076,.118],.031);
  }
  const face=(role,dir,x,y,w,h,depth,taper=0,tilt=0)=>{
    add(role,patch(12,4,(u,v)=>{
      const a=u*2-1;
      return [x+a*w*.5*(1+taper*(v-.5)),y+(v-.5)*h*(1-.23*a**8)+tilt*a,dir*(L+depth-.009*a*a)];
    },dir<0));
  };
  const eye=H(L)-.123, tailY=H(-L)-.152;
  const intakeY=mix(floor,eye,.443);
  face('black',1,0,intakeY,.97,(eye-floor)*.59,.016,rally?.21:-.28);
  face('grille',1,0,intakeY,.874,(eye-floor)*.47,.029,rally?.21:-.28);
  if(rally) face('grille',1,0,eye,.652,.121,.023);
  box('chrome',[0,eye+.026,L+.026],[.081,.048,.021]);
  face('black',-1,0,tailY,1.624,gt?.227:.169,.017);
  if(!gt) {
    face('tail',-1,0,tailY,exotic?1.56:.71,exotic?.042:.029,.035);
    if(exotic) face('grille',-1,0,tailY-.126,1.326,.066,.02);
  }
  const plateY=(tailY+floor)/2+.015;
  face('seam',-1,0,plateY,.645,.195,.015,.29);
  // Стык крышки багажника и узкая кромка над нишей номера.
  line('seam',[[-.813,tailY+.067,-L-.009],[-.801,tailY-.107,-L-.011],
    [-.55,plateY+.132,-L-.012],[0,plateY+.127,-L-.012],
    [.55,plateY+.132,-L-.012],[.801,tailY-.107,-L-.011],[.813,tailY+.067,-L-.009]],.006,40);
  box('chrome',[0,plateY+.106,-L-.025],[.601,.015,.037],.006);
  box('black',[0,plateY,-L-.01],[.526,.163,.046],.02);
  add('badge',new T.PlaneGeometry(.469,.118).rotateY(Math.PI).translate(0,plateY,-L-.036));
  box('black',[0,floor+.078,-L-.004],[1.585,.18,.14],.049);
  for(let i=-2;i<=2;i++) box('black',[i*.173,floor+.033,-L-.031],[.02,.166,.171],.008,-.17);
  const pipe={x:exotic?.493:.633,y:floor+.104,z:-L-.136,lamp:{x:.616,y:eye,z:L+.056}};
  for(const s of [-1,1]){
    face('grille',1,s*.653,intakeY,.232,(eye-floor)*.5,.02,-.26);
    face('black',1,s*.576,eye,.446,.14,.021,-.05,s*.028);
    face('head',1,s*.576,eye,.402,.106,.033,-.05,s*.028);
    for(const x of [.497,.605]) {
      add('chrome',new T.TorusGeometry(.043,.009,6,22).translate(s*x,eye,L+.046));
      add('led',new T.SphereGeometry(.034,12,8).translate(s*x,eye,L+.046));
    }
    line('led',[[s*.38,eye-.053,L+.045],[s*.599,eye-.043,L+.051],[s*.773,eye+.006,L+.045],[s*.795,eye+.064,L+.038]],.012);
    if(gt) {
      for(const x of [.451,.68]){
        add('chrome',new T.TorusGeometry(.096,.009,6,28).translate(s*x,tailY,-L-.031));
        add('tail',new T.TorusGeometry(.069,.022,8,32).translate(s*x,tailY,-L-.052));
      }
    } else {
      face('tail',-1,s*.605,tailY,.414,rally?.125:.082,.049,0,s*(rally?.021:-.012));
      for(let i=0;i<3;i++) box('black',[s*(.48+i*.1),tailY,-L-.053],[.013,rally?.13:.09,.014],.004,.025);
    }
    face('tail',-1,s*.657,plateY-.046,.185,.028,.022);
    for(const offset of gt?[-.077,.077]:[0]){
      const x=s*(pipe.x+offset), rad=gt?.061:.08;
      add('chrome',new T.CylinderGeometry(rad,rad,.122,24,1,true).rotateX(Math.PI/2).translate(x,pipe.y,-L-.079));
      add('chrome',new T.TorusGeometry(rad,.009,6,24).translate(x,pipe.y,-L-.14));
      add('tyre',new T.CircleGeometry(rad,24).rotateY(Math.PI).translate(x,pipe.y,-L-.115));
    }
    if(rally){
      box('black',[s*.586,1.132,-2.066],[.058,.321,.137],.018,.25);
      box('paint',[s*.895,1.283,-2.125],[.033,.14,.32],.014,.09);
    }
  }
  const wingY=rally?1.288:H(-L)+.065;
  box(rally?'paint':'black',[0,wingY,-L+.083],[rally?1.813:1.648,rally?.059:.064,.232],.029,.14);
  face('tail',-1,0,wingY-.012,.432,.021,.046);
  const body=finish();
  // Загибаем оптику и панели вместе с бамперами. Переносим нормали
  // обратной транспонированной матрицей, чтобы сохранить плавные блики.
  const bend=(x,y,z)=>{
    const k=T.MathUtils.smoothstep(Math.abs(z),L-.491,L);
    if(z>0) {
      const arch=exotic?.194:rally?.106:.158;
      return z-k*(arch*(.55*x*x+.64*x**4)+.053*T.MathUtils.smoothstep(y,eye-.08,eye+.17));
    }
    const recess=.047*(1-T.MathUtils.smoothstep(Math.abs(x),.21,.41))*
      (1-T.MathUtils.smoothstep(Math.abs(y-plateY),.07,.148));
    return z+k*(.102*x**4+.052*x*x+recess+.05*T.MathUtils.smoothstep(y,tailY+.02,tailY+.19));
  };
  for(const {geo} of body){
    const {position:p,normal:n}=geo.attributes, step=.0001;
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      if(Math.abs(z)<L-.492) continue;
      const nz=bend(x,y,z), dx=(bend(x+step,y,z)-nz)/step;
      const dy=(bend(x,y+step,z)-nz)/step, dz=(bend(x,y,z+step)-nz)/step;
      const c=n.getZ(i)/dz,a=n.getX(i)-dx*c,b=n.getY(i)-dy*c;
      const mag=Math.hypot(a,b,c)||1;
      n.setXYZ(i,a/mag,b/mag,c/mag); p.setZ(i,nz);
    }
  }
  pipe.z=bend(pipe.x,pipe.y,pipe.z);
  pipe.lamp.z=bend(pipe.lamp.x,eye,pipe.lamp.z);
  const parts={body:{meshes:body},pipe,r}, meshes=wheels(kind,r);
  for(const id of ['FL','FR','RL','RR']){
    const z=id[0]==='F'?axle:-axle;
    parts['wheel'+id]={meshes,pos:V((id[1]==='L'?1:-1)*(W(z)-.149),r,z)};
  }
  return parts;
}
