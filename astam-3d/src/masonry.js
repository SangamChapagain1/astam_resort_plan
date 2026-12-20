import * as T from '../vendor/three.module.min.js';

import {RoundedBoxGeometry} from '../vendor/RoundedBoxGeometry.js';

const UP = new T.Vector3(0,1,0);
const vec = p => new T.Vector3(...p);

// Batch static surfaces by material. All wall and roof UVs are laid out in metres.
export class Builder {
  constructor(group) {
    this.group = group;
    this.buffers = new Map();
  }

  buffer(material) {
    if (!this.buffers.has(material)) this.buffers.set(material, {points:[],uv:[],index:[]});
    return this.buffers.get(material);
  }

  face(mat, a, b, c, d) {
    const {points,uv,index} = this.buffer(mat);
    const i = points.length / 3, size = mat.userData.meters ?? 1;
    const origin = vec(a), u = vec(b).sub(origin);
    if (u.lengthSq()<1e-10) return;
    u.normalize();
    const v = vec(d ?? c).sub(origin);
    v.addScaledVector(u,-v.dot(u)).normalize();
    // Orient the grain along the length of each board. Vary the cut so
    // adjacent slats and beams don't repeat the same knot at the same end.
    const grain=mat.userData.grain;
    const rotate=grain&&origin.distanceToSquared(vec(b))<origin.distanceToSquared(vec(d??c));
    const cut=grain?(a[0]*.411+a[2]*.824+a[1]*.323)%1:0;
    const course=mat.userData.masonry?(a[0]*.624+a[2]*.343)%1:0;
    for(const p of (d ? [a,b,c,d] : [a,b,c])){
      const pos = vec(p).sub(origin);
      points.push(...p);
      uv.push(pos.dot(rotate?v:u)/size+cut+course,pos.dot(rotate?u:v)/size+cut*.83);
    }
    index.push(i,i+1,i+2);
    if(d) index.push(i,i+2,i+3);
  }

  box(mat, x,y,z, w,h,d, yaw=0, pitch=0) {
    const cs=Math.cos(yaw), sn=Math.sin(yaw), co=Math.cos(pitch), si=Math.sin(pitch);
    const point=(a,b,c)=>{
      const t=c*co+b*si;
      return [x+a*cs+t*sn, y+b*co-c*si, z-a*sn+t*cs];
    };
    const a=w/2,b=h/2,c=d/2;
    const corners=[
      point(-a,-b,-c),point(a,-b,-c),point(a,-b,c),point(-a,-b,c),
      point(-a,b,-c),point(a,b,-c),point(a,b,c),point(-a,b,c)
    ];
    for(const [i,j,k,l] of [[1,0,4,5],[3,2,6,7],[0,3,7,4],[2,1,5,6],[4,7,6,5],[0,1,2,3]]){
      this.face(mat,corners[i],corners[j],corners[k],corners[l]);
    }
  }

  cushion(mat,x,y,z,w,h,d,yaw=0,pitch=0){
    const geo=new RoundedBoxGeometry(w,h,d,2,Math.min(.062,h*.43));
    geo.rotateX(pitch);
    geo.rotateY(yaw);
    geo.translate(x,y,z);
    const {points,uv,index}=this.buffer(mat);
    const k=points.length/3;
    points.push(...geo.attributes.position.array);
    uv.push(...geo.attributes.uv.array);
    for(let j=0;j<geo.attributes.position.count;j++)index.push(k+j);
    geo.dispose();
  }

  // Two sewn panels under tension, with a pinched perimeter and soft folds.
  pillow(mat,x,y,z,width,height,depth,yaw=0,tilt=0){
    const {points,uv,index}=this.buffer(mat);
    const co=Math.cos(yaw),sn=Math.sin(yaw),cs=Math.cos(tilt),si=Math.sin(tilt);
    const n=12;
    for(const side of [-1,1]){
      for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
        const u=j*2/n-1,v=i*2/n-1,k=points.length/3;
        const bulge=Math.pow(Math.max(0,(1-u*u)*(1-v*v)),.56);
        const pinch=1-.16*(Math.cos(18*u+2*v)+Math.cos(23*v-u))*(1-bulge)**2;
        const a=u*width*(.455+.045*v*v);
        const h=v*height*(.458+.042*u*u);
        const d=side*depth*.54*bulge*pinch+.019*Math.sin(3*u+v);
        const c=d*cs+h*si;
        points.push(x+co*a+sn*c,y+h*cs-d*si,z-sn*a+co*c);
        uv.push(j/n,i/n);
        if(i&&j){
          if(side>0)index.push(k-n-2,k-n-1,k,k-n-2,k,k-1);
          else index.push(k-n-2,k,k-n-1,k-n-2,k-1,k);
        }
      }
    }
  }

  rod(mat, from, to, radius, top=radius, sides=8) {
    const a=vec(from),b=vec(to),axis=b.clone().sub(a);
    if (axis.lengthSq()<1e-8) return;
    axis.normalize();
    const u=new T.Vector3().crossVectors(axis,Math.abs(axis.y)>.96?new T.Vector3(0,0,1):UP).normalize();
    const v=new T.Vector3().crossVectors(axis,u);
    let previous;
    for(let i=0;i<=sides;i++){
      const angle=i*Math.PI*2/sides;
      const radial=u.clone().multiplyScalar(Math.cos(angle)).addScaledVector(v,Math.sin(angle));
      const lo=a.clone().addScaledVector(radial,radius).toArray();
      const hi=b.clone().addScaledVector(radial,top).toArray();
      if(previous){
        this.face(mat,previous.lo,lo,hi,previous.hi);
        if(top>0) this.face(mat,to,previous.hi,hi);
      }
      previous={lo,hi};
    }
  }

  finish(){
    for(const [material,{points,uv,index}] of this.buffers) {
      if (!index.length) continue;
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      geo.setIndex(index);
      geo.computeVertexNormals();
      const mesh=new T.Mesh(geo,material);
      mesh.receiveShadow=true;
      mesh.castShadow=!material.transparent;
      this.group.add(mesh);
    }
    this.buffers.clear();
  }
}

export function frame(a,b) {
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const ux=(b[0]-a[0])/length,uz=(b[1]-a[1])/length;
  const at=(s,y,t=0)=>[a[0]+s*ux-t*uz,y,a[1]+s*uz+t*ux];
  return {length,at,angle:-Math.atan2(uz,ux)};
}

export function walls(builder,mat,ring,bottom,top) {
  for(let i=1;i<ring.length;i++){
    const [x,z]=ring[i-1],[a,b]=ring[i];
    builder.face(mat,[x,bottom(x,z),z],[a,bottom(a,b),b],[a,top,b],[x,top,z]);
  }
}

// Sample long walls between the corner posts too. A straight line between
// two high corners can leave a visible gap over a hollow in a terrace.
export function stoneBase(b,mat,ring,floor,top,depth=.26,spacing=.38){
  const {points,uv,index}=b.buffer(mat),tile=mat.userData.meters??3;
  let run=0;
  for(let i=1;i<ring.length;i++){
    const {length,at}=frame(ring[i-1],ring[i]);
    const n=Math.ceil(length/spacing);
    for(let j=0;j<=n;j++){
      const s=j*length/n,[x,,z]=at(s,top);
      const bottom=Math.min(top-.12,floor(x,z)-depth);
      const start=points.length/3;
      points.push(x,bottom,z,x,top,z);
      uv.push((run+s)/tile,(bottom-top)/tile,(run+s)/tile,0);
      if(j)index.push(start-2,start,start+1,start-2,start+1,start-1);
    }
    run+=length;
  }
}

export function slab(builder,mat,ring,y,holes=[]) {
  const vertices=r=>r.slice(0,-1).map(([x,z])=>new T.Vector2(x,z));
  const pts=vertices(ring),cuts=holes.map(vertices);
  const {points,uv,index}=builder.buffer(mat);
  const start=points.length/3;
  for(const {x,y:z} of [...pts,...cuts.flat()]){
    points.push(x,typeof y==='function'?y(x,z):y,z);
    uv.push(x/mat.userData.meters,-z/mat.userData.meters);
  }
  for(const [a,b,c] of T.ShapeUtils.triangulateShape(pts,cuts))index.push(start+c,start+b,start+a);
}

export function lantern(b,m,x,y,z,scale=1) {
  m.fittings.place(b.group,'Lantern',[x,y,z],0,scale);
}
