// Connectivity is checked against the same barriers and step limit as walk mode.
// The tests include vegetation and furniture, and never rely on the E/R shortcuts.
import assert from 'node:assert/strict';

export function checkAccess(site, start){
  const doors=[...site.rooms.map(r=>[r.feature.name,r.entry]),...site.villas.map(v=>['villa '+v.x,[v.x,v.south+4.85]])];
  const step=.4;
  const seen=new Set(),cache=new Map();
  const queue=[[0,0,site.walkFloor(...start)]];
  const key=(a,b)=>a*10000+b;
  seen.add(key(0,0));
  for(let p=0;p<queue.length&&doors.length;p++){
    const [i,j,y]=queue[p];
    const x=start[0]+step*i,z=start[1]+step*j;
    for(let k=doors.length-1;k>=0;k--){
      const [a,c]=doors[k][1];
      if(Math.hypot(x-a,z-c)<.34&&Math.abs(site.walkFloor(a,c)-y)<.22)doors.splice(k,1);
    }
    for(const [a,c] of [[i-1,j],[i+1,j],[i,j-1],[i,j+1]]){
      const k=key(a,c);
      if(seen.has(k))continue;
      const u=start[0]+step*a,v=start[1]+step*c;
      if(u< -46||u>57||v< -78||v>79)continue;
      if(!cache.has(k))cache.set(k,site.blocked(u,v)?null:site.walkFloor(u,v));
      const h=cache.get(k);
      if(h===null||Math.abs(h-y)>.235||site.blocked((x+u)/2,(z+v)/2))continue;
      seen.add(k);queue.push([a,c,h]);
    }
  }
  assert(!doors.length,'Entrance unreachable from pool terrace '+JSON.stringify(doors));
  console.log('All 16 door approaches connected to the pool terrace.');

  for(const room of site.rooms.filter(r=>r.stair)){
    const {u,w,start}=room.stair;
    for(let k=0;k<room.floors;k++){
      const from=k?[u+w*.5,start-.41]:[0,room.walkIn];
      const targets=[room.landing];
      if(k<room.floors-1)targets.push([u-w*.5,start-.41]);
      const nodes=[[0,0]],visited=new Set([key(0,0)]);
      const y=room.base+k*3.1;
      for(let i=0;i<nodes.length&&targets.length;i++){
        const [a,b]=nodes[i],x=from[0]+a*.12,z=from[1]+b*.12;
        for(let j=targets.length-1;j>=0;j--)if(Math.hypot(targets[j][0]-x,targets[j][1]-z)<.145)targets.splice(j,1);
        for(const [di,dj] of [[1,0],[0,1],[-1,0],[0,-1]]){
          const addr=key(a+di,b+dj);
          if(visited.has(addr))continue;
          visited.add(addr);
          const point=room.point(x+.12*di,z+.12*dj);
          if(!room.contains(...point)||site.blocked(...point,y)||Math.abs(site.walkFloor(...point,y)-y)>.09)continue;
          nodes.push([a+di,b+dj]);
        }
      }
      assert(!targets.length,room.feature.name+' inaccessible stair or landing on floor '+(k+1)+' '+JSON.stringify(targets));
    }
  }
  console.log('All staircases and upper landings reachable on foot.');
}
