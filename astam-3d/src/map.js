import {center} from './site.js';
import {contextRoads} from './neighborhood.js';

export function mapDisplay(world,ground,groups,route,rooms,estimates) {
  const map=document.getElementById('map'),ctx=map.getContext('2d');
  const where=document.getElementById('location-text');
  const altitude=document.getElementById('altitude');
  const roads=contextRoads(world.neighborhood.roads);
  const size=map.width,mid=size/2;
  const relief=document.createElement('canvas');
  const width=720;
  relief.width=relief.height=width;
  const context=relief.getContext('2d');
  const pixels=context.createImageData(width,width);
  for(let j=0;j<width;j++)for(let i=0;i<width;i++){
    const x=(i-width/2)*2,z=(j-width/2)*2;
    const h=ground.elevation(x,z);
    const shade=Math.max(-14,Math.min(14,(ground.elevation(x+3,z+3)-ground.elevation(x-3,z-3))*3));
    const contour=(h%4)<.49;
    const value=shade+Math.min(18,(h-1480)*.28)-(contour?12:0);
    pixels.data.set([40+value,60+value,49+value,255],(j*width+i)*4);
  }
  context.putImageData(pixels,0,0);
  const locations=[...world.zones,...world.buildings].map(f=>({f,point:center(f.ring)}));
  return function draw(actor,mode,heading,selected,room,door){
    const local=mode==='walk';
    const radius=room?(room.id===13||room.id===7?24:13):local?54:133,scale=mid/radius;
    const x=local?actor.x:0,z=local?actor.z:0;
    const xy=([a,b])=>[mid+(a-x)*scale,mid+(b-z)*scale];
    ctx.fillStyle='#263e32';ctx.fillRect(0,0,size,size);
    ctx.drawImage(relief,width/2+(x-radius)/2,width/2+(z-radius)/2,radius,radius,0,0,size,size);
    function trace(ring,stroke,fill,lineWidth=2){
      ctx.beginPath();
      ring.forEach((point,i)=>ctx[i?'lineTo':'moveTo'](...xy(point)));
      if(fill){ctx.fillStyle=fill;ctx.fill();}
      if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lineWidth;ctx.stroke();}
    }
    if(groups.neighborhood.visible){
      for(const f of roads)trace(f.points,'#dcc9a195',null,Math.max(2,scale*1.7));
      if(estimates.visible)for(const f of world.neighborhood.satellite.buildings){
        const [u,v]=f.ring[0];
        if(Math.abs(u-x)<radius+25&&Math.abs(v-z)<radius+25)trace(f.ring,'#cdcda88a',null,1.5);
      }
      for(const f of world.neighborhood.buildings){
        const [u,v]=f.ring[0];
        if(Math.abs(u-x)<radius+25&&Math.abs(v-z)<radius+25)trace(f.ring,'#c9c9ad80','#dbc4ab77',1.25);
      }
    }
    trace(world.boundary.ring,'#ffe2a8df','#f5db951f',2.4);
    if(groups.neighborhood.visible)trace(world.access.drive,'#ffecd4de',null,Math.max(3.4,scale*2.6));
    if(groups.concept.visible){
      ctx.setLineDash([6,4]);trace(world.access.spur,'#8de4da',null,Math.max(3.5,scale*1.94));ctx.setLineDash([]);
    }
    if(groups.existing.visible)for(const f of world.buildings)trace(f.ring,'#fff2d98c','#cebc9fbb');
    if(groups.concept.visible)for(const f of world.zones){
      const water=f.id===4&&f.part===2;
      trace(f.ring,selected?.userData.feature===f?'#ffecaa':'#e9edcc70',water?'#73c5ca':'#c1c98d66');
    }
    if(groups.trail.visible){
      trace(route.path,'#2d241d82',null,6);
      trace(route.path,'#f3c87c',null,3.1);
    }
    for(const r of rooms){
      if(!groups[r.proposed?'concept':'existing'].visible)continue;
      const [a,c]=r.entry;
      const [px,pz]=xy(r.point?r.point(0,0):[a,c-4.85]);
      ctx.beginPath();ctx.arc(px,pz,room===r?7:4.8,0,Math.PI*2);
      ctx.fillStyle='#ffda91';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#58422c';ctx.stroke();
      if(room===r&&r.stair){
        trace(r.stair.cut,'#fff3c3','#937243',2);
      }
    }
    if(groups.concept.visible){
      const [px,pz]=xy([-9.6,-66]);
      ctx.beginPath();ctx.arc(px,pz,13.5,0,Math.PI*2);
      ctx.fillStyle='#204d49';ctx.fill();ctx.lineWidth=1.9;ctx.strokeStyle='#ade6cf';ctx.stroke();
      ctx.fillStyle='#f0ffec';ctx.font='bold 19px system-ui';ctx.textAlign='center';ctx.fillText('P',px,pz+7);
      const {x:a,z:b}=world.access.bay;
      ctx.beginPath();ctx.arc(...xy([a,b]),5.5,0,Math.PI*2);ctx.fillStyle='#8de4da';ctx.fill();ctx.stroke();
    }
    const [u,v]=xy([actor.x,actor.z]);
    ctx.save();ctx.translate(u,v);ctx.rotate(Math.PI-heading);
    ctx.beginPath();
    ctx.moveTo(0,0);ctx.arc(0,0,84,-Math.PI*.675,-Math.PI*.325);
    ctx.closePath();
    const cone=ctx.createRadialGradient(0,0,0,0,0,84);
    cone.addColorStop(0,'#fffbe48a');cone.addColorStop(1,'#fffbe400');
    ctx.fillStyle=cone;ctx.fill();
    ctx.beginPath();ctx.moveTo(0,-18);ctx.lineTo(12,13);ctx.lineTo(0,7);ctx.lineTo(-12,13);ctx.closePath();
    ctx.fillStyle='#fffcef';ctx.strokeStyle='#17251c';ctx.lineWidth=2.7;ctx.stroke();ctx.fill();ctx.restore();
    altitude.textContent=local?'≈ '+Math.round(ground.base+actor.y).toLocaleString('en')+' m elevation':
      '≈ '+world.fields.modeledRangeM.map(n=>Math.round(n).toLocaleString('en')).join('–')+' m · modeled';
    let closest=Infinity,name='Astam hillside';
    for(const {point:[px,pz],f} of locations){
      if(f.status?!groups.concept.visible:!groups.existing.visible)continue;
      const distance=Math.hypot(actor.x-px,actor.z-pz);
      if(distance>=closest||distance>17)continue;
      closest=distance;
      name=f.status&&f.id===4?'Swimming terrace':f.status&&f.id===6?'Mini villas':f.name;
    }
    if(groups.concept.visible&&actor.x>-4.61&&actor.x<16.4&&actor.z>-30.36&&actor.z<-14.35)name='Swimming terrace';
    if(door)name=door.name||door.feature.name;
    if(room&&local){
      const k=room.levelAt(actor.y);
      altitude.textContent=(room.name||room.feature.name)+(room.floors>1?' · '+(k?'Floor '+(k+1):'Ground'):'');
      name=room.names[k];
    }
    where.textContent=local?name:'Astam Resort';
  };
}
