// Furnishing plans are illustrative. The supplied polygons describe only the
// exterior walls. Coordinates are in each building's own entrance frame.
import {flowers,entryFrame,nameplate} from './craft.js';

const TAU=Math.PI*2;
const sides=[-1,1];
export function decorate(b,m,p){
  const {xyz,angle,id,block}=p;
  for(let level=0;level<p.floors;level++){
    const y=level*3.1;
    const at=(x,h,z)=>xyz(x,y+h,z);
    const detailing=entryFrame(b,m,at,angle);
    const box=(mat,x,h,z,w,t,d,a=0)=>b.box(mat,...at(x,h,z),w,t,d,angle+a);
    const soft=(mat,x,h,z,w,t,d,a=0,tilt=0)=>b.cushion(mat,...at(x,h,z),w,t,d,angle+a,tilt);
    const rod=(mat,x,h,z,u,v,d,r,t=r,n=8)=>b.rod(mat,at(x,h,z),at(u,v,d),r,t,n);
    const post=(mat,x,z,start,end,r,t=r,n=12)=>rod(mat,x,start,z,x,end,z,r,t,n);
    const furniture=(x,z,w,d,a=0)=>block(level,x,z,w,d,a);
    const tex=[m.madder,m.blue,m.saffron,m.ivory];
    function rug(x,z,w,d,mat=m.madder){
      m.fittings.place(b.group,'Rug',at(x,0,z),angle+(d>w?Math.PI/2:0),
        [Math.max(w,d),1,Math.min(w,d)],mat===m.madder);
    }
    function pendant(x,z,drop=.68,scale=1,ceiling=2.91,power){
      const h=ceiling-drop;
      post(m.bronze,x,z,h+.22*scale,ceiling,.012,.012,6);
      post(m.bronze,x,z,ceiling-.047,ceiling,.078*scale,.081*scale,14);
      post(m.brass,x,z,ceiling-.055,ceiling-.042,.076*scale,.076*scale,14);
      m.fittings.place(b.group,'Pendant',at(x,h,z),angle,scale);
      p.lights.push({level,point:at(x,h-.14*scale,z),power});
    }
    function plant(x,z,scale=1,h=0){
      post(m.ceramic,x,z,h,h+.43*scale,.162*scale,.245*scale);
      post(m.brass,x,z,h+.38*scale,h+.43*scale,.255*scale);
      post(m.ebony,x,z,h+.43*scale,h+.44*scale,.219*scale);
      p.plants.push([...at(x,h+.417*scale,z),scale*.813]);
      if(!h)furniture(x,z,.44*scale,.44*scale);
    }
    function books(x,h,z,n){
      for(let k=0;k<n;k++){
        const t=.19+.027*((k*17)%5),u=x+k*.077;
        box(tex[k%4],u,h+t*.5,z,.069,t,.18);
        box(m.brass,u,h+.052,z-.092,.066,.013,.007);
      }
    }
    function shelf(x,z,w){
      box(m.beam,x,1.12,z+.155,w,2.24,.077);
      for(const sign of sides)box(m.timber,x+sign*w/2,1.12,z,.084,2.24,.41);
      for(let k=0;k<=5;k++){
        const h=.133+k*.412;
        box(m.timber,x,h,z,w,.058,.406);
        if(k<5)books(x-w*.45+(k%2)*.37,h+.031,z-.06,Math.floor(w*7.4));
      }
      furniture(x,z,w,.42);
    }
    function cocktail(x,z){
      post(m.beam,x,z,.036,.374,.257,.196,18);
      post(m.brass,x,z,.373,.398,.56,.56,24);
      post(m.tile,x,z,.398,.45,.58,.58,24);
      post(m.ceramic,x,z,.45,.61,.071,.096);
      post(m.ceramic,x,z,.61,.696,.096,.045);
      flowers(detailing,x,.701,z,.82,Math.round(16+Math.abs(x*9)));
      for(const s of sides){
        post(m.ivory,x+s*.31,z-.08,.45,.467,.104);
        post(m.ivory,x+s*.31,z-.08,.467,.555,.048,.065);
        post(m.ebony,x+s*.31,z-.08,.555,.558,.054);
      }
      furniture(x,z,1.05,1.05);
    }
    function sofa(x,z,a=0,w=2.27,fabric=m.ivory){
      const point=(u,d)=>[x+u*Math.cos(a)+d*Math.sin(a),z-u*Math.sin(a)+d*Math.cos(a)];
      box(m.beam,x,.206,z,w,.26,.83,a);
      const [u,v]=point(0,.363);
      soft(fabric,u,.611,v,w,.782,.204,a,.11);
      for(const s of sides){
        const [l,r]=point(s*(w/2-.077),0);
        soft(fabric,l,.484,r,.179,.454,.9,a);
        const [a1,b1]=point(s*(w-.36)*.25,-.066);
        soft(fabric,a1,.426,b1,(w-.38)*.5,.183,.694,a);
        const [a2,b2]=point(s*(w*.5-.427),.106);
        b.pillow(s<0?m.weave:m.madder,...at(a2,.721,b2),.498,.473,.227,angle+a+s*.224,.23);
      }
      furniture(x,z,w,.95,a);
    }
    function bed(x,z,w=1.82,fabric=m.blue){
      box(m.beam,x,.25,z,w+.12,.346,2.1);
      box(m.timber,x,.73,z+1.05,w+.36,1.46,.125);
      for(let j=0;j<=14;j++)box(m.beam,x+(j-7)*(w+.26)/14,.884,z+.965,.051,1.09,.066);
      soft(m.ivory,x,.502,z,w,.24,2.06);
      m.fittings.place(b.group,'Bedding',at(x,0,z),angle+Math.PI,[w/1.92,1,1],fabric===m.madder);
      for(const s of sides){
        b.pillow(m.ivory,...at(x+s*w*.231,.899,z+.763),w*.47,.543,.336,angle+s*.061,-.39);
        b.pillow(s<0?fabric:m.weave,...at(x+s*w*.208,.878,z+.497),w*.366,.437,.252,angle-s*.129,-.211);
        const side=x+s*(w/2+.354);
        box(m.beam,side,.281,z+.71,.49,.56,.523);
        box(m.timber,side,.58,z+.71,.54,.053,.571);
        for(const h of [.219,.408]){
          box(m.timber,side,h,z+.435,.434,.166,.037);
          box(m.brass,side,h,z+.392,.161,.023,.062);
        }
        m.fittings.place(b.group,'Bedside',at(side,.606,z+.71),angle,.898);
        p.lights.push({level,point:at(side,.976,z+.71),power:1.46});
      }
      furniture(x,z,w+.12,2.17);
      furniture(x,z+.7,w+1.27,.61);
    }
    function dining(x,z,n=2){
      const len=n*.813;
      box(m.timber,x,.769,z,1.06,.083,len);
      for(const s of sides){
        for(const t of sides)box(m.beam,x+s*.397,.38,z+t*(len*.5-.15),.084,.76,.084);
        for(let j=0;j<n;j++){
          const d=z+(j-(n-1)*.5)*.813,u=x+s*.794;
          box(m.beam,u,.402,d,.497,.086,.482);
          box(m.blue,u,.482,d,.498,.087,.478);
          box(m.timber,u+s*.218,.71,d,.065,.55,.472);
          for(const sign of sides)for(const end of sides)box(m.beam,u+sign*.19,.212,d+end*.186,.042,.415,.042);
          post(m.ivory,x+s*.301,d,.813,.836,.165,.179,14);
          post(m.brass,x+s*.301,d,.836,.841,.12,.12,12);
          post(m.ivory,x+s*.301,d,.841,.844,.114,.114,12);
          post(m.ceramic,x+s*.227,d+.246,.813,.911,.045,.066);
          post(m.ebony,x+s*.227,d+.246,.911,.915,.055);
          for(const v of [-1,1]){
            box(m.bronze,x+s*.314,.828,d+v*.201,.205,.009,.012);
            box(m.brass,x+s*.239,.838,d+v*.201,.075,.01,.032);
          }
        }
      }
      box(m.madder,x,.817,z,.215,.008,len);
      plant(x,z,.24,.825);
      furniture(x,z,2.078,len);
      pendant(x,z,.82,1.21);
    }
    function counter(x,z,w){
      box(m.beam,x,.515,z,w,1.03,.73);
      for(let j=0;j<Math.floor(w/.115);j++)box(m.timber,x-w/2+.07+.115*j,.531,z-.391,.067,.932,.054);
      box(m.tile,x,1.066,z,w+.114,.099,.885);
      box(m.brass,x,.955,z-.427,w,.021,.045);
      box(m.light,x,.992,z-.416,w-.032,.016,.018);
      box(m.brass,x,.093,z-.427,w,.031,.045);
      for(const s of sides)plant(x+s*(w*.5-.24),z,.383,1.12);
      box(m.ebony,x,1.132,z,.527,.035,.316);
      box(m.ivory,x,1.154,z,.458,.015,.278);
      box(m.copper,x+.036,1.172,z,.014,.015,.253);
      if(w>3.5){
        post(m.brass,x+1.22,z,1.114,1.161,.115);
        post(m.bronze,x+1.22,z,1.161,1.264,.024);
        post(m.brass,x+1.22,z,1.183,1.276,.106,.032,16);
        post(m.brass,x+1.22,z,1.275,1.315,.027);
        for(let i=0;i<3;i++)box(tex[i],x-1.17+i*.013,1.146+i*.055,z,.362,.052,.26,i*.09);
      }
      furniture(x,z,w+.12,.882);
    }
    function partition(from,to,z){
      const w=to-from,x=(from+to)/2;
      box(m.plaster,x,1.45,z,w,2.9,.148);
      box(m.timber,x,.085,z,w,.17,.203);
      for(const u of [from,to])box(m.beam,u,1.45,z,.105,2.9,.217);
      furniture(x,z,w,.191);
    }
    function woven(x,z){
      box(m.beam,x,1.684,z,1.92,1.17,.065);
      box(m.ivory,x,1.684,z-.04,1.844,1.08,.03);
      for(let i=-3;i<=3;i++){
        const u=x+i*.234,h=1.61+.09*Math.cos(i*1.97);
        box(i%2===0?m.blue:m.madder,u,h,z-.062,.173,.173,.018,.0);
        box(m.saffron,u,h,z-.073,.073,.073,.014);
      }
      for(const s of sides)box(m.madder,x,1.684+s*.413,z-.057,1.83,.039,.014);
    }

    if(id===13){
      // Double-height lobby under the existing polygonal lantern. The tree,
      // timber ribs and suspended brass rings leave the gallery sightline open.
      const {u,d,r}=p.atrium;
      if(!level){
        // Under the gallery, a slatted ceiling narrows between the radial beams.
        // Keep the opening over the tree and a clear walking height below.
        for(let j=0;j<44;j++){
          const z=.257+j*.175,w=5.28-.274*z;
          box(m.timber,0,2.869,z,w,.064,.164);
          for(const s of sides)box(m.brass,s*(w/2-.248),2.833,z,.025,.012,.162);
        }
        for(const s of sides){
          const a=-s*.136;
          box(m.beam,2.097*s,2.784,4, .14,.132,7.82,a);
          box(m.copper,2.097*s,2.711,4,.161,.018,7.82,a);
        }
        for(const z of [1.24,3.54,5.84]){
          const w=5.28-.274*z;
          box(m.beam,0,2.762,z,w,.153,.141);
          box(m.timber,0,2.687,z,w,.029,.194);
          for(const s of sides){
            box(m.brass,s*(w*.5-.21),2.744,z,.082,.146,.159);
          }
          pendant(0,z+.46,.442,1.071,2.84,5.65);
        }
        for(let i=0;i<16;i++){
          const a=TAU*i/16,px=u+Math.cos(a)*r,pz=d+Math.sin(a)*r;
          if(i%4===2){
            post(m.stone,px,pz,0,.57,.33,.31,10);
            post(m.timber,px,pz,.57,2.74,.212,.19,10);
            post(m.brass,px,pz,.61,.688,.239);
            for(const h of [.707,.769,2.42,2.51,2.574]){
              post(m.beam,px,pz,h,h+.039,.238,.241,12);
              post(m.brass,px,pz,h+.039,h+.052,.239,.238,12);
            }
            for(const side of sides)for(const turn of [0,Math.PI/2]){
              const ex=Math.sin(a+turn)*side,ez=Math.cos(a+turn)*side;
              rod(m.timber,px,2.162,pz,px+.673*ex,2.778,pz+.673*ez,.071,.092,8);
            }
            post(m.beam,px,pz,2.61,2.9,.23,.44,10);
            furniture(px,pz,.54,.54);
          }
          const point=(j,rad,h)=>at(u+rad*Math.cos(TAU*j/16),h,d+rad*Math.sin(TAU*j/16));
          for(const [rad,h] of [[2.56,4.33],[2.54,4.43],[1.69,4.96]]){
            b.rod(m.brass,point(i,rad,h),point(i+1,rad,h),.041);
          }
          if(i%2===0){
            b.rod(m.bronze,point(i,2.54,4.42),point(i,2.54,6.02),.015);
            b.rod(m.beam,point(i,2.54,6.02),point(i,5.79,6.02),.114);
            b.rod(m.timber,point(i,2.54,6.02),point(i+2,2.54,6.02),.115);
            pendant(u+2.54*Math.cos(a),d+2.54*Math.sin(a),.45+.34*(i%4===0),1.16,4.33);
          }
        }
        // Join the 32 facets to the actual gallery opening above. Narrow
        // battens catch the clerestory light and a recessed strip washes the soffit.
        for(let i=0;i<32;i++){
          const a=(i+.5)*TAU/32;
          const radial=(mat,rad,h,w,t,depth,offset=0)=>{
            const theta=a+offset;
            box(mat,u+Math.sin(theta)*rad,h,d+Math.cos(theta)*rad,w,t,depth,theta);
          };
          radial(m.beam,r-.05,2.916,.818,.307,.148);
          radial(m.timber,r-.098,3.092,.815,.065,.163);
          radial(m.brass,r-.173,3.038,.791,.018,.021);
          radial(m.timber,r-.11,2.782,.816,.074,.184);
          radial(m.light,r-.126,2.742,.779,.014,.037);
          for(let j=-2;j<=2;j++)radial(m.timber,r-.127,2.916,.074,.196,.048,j*.039);
          // Brass collars, handrail inlay and paired wood spindles.
          for(const s of sides){
            radial(m.timber,r-.007,3.624,.044,.989,.056,s*.061);
            for(const h of [3.313,3.873])radial(m.brass,r-.007,h,.055,.05,.064,s*.061);
          }
          radial(m.brass,r-.042,4.139,.807,.024,.029);
          if(i%2===0){
            radial(m.timber,r+.47,2.834,.085,.142,1.046);
            radial(m.copper,r+.169,2.743,.105,.058,.458);
          }
          // Individually mitred wood segments and two thin brass floor rings.
          radial(m.timber,1.37,.566,.256,.101,.315);
          radial(m.brass,1.521,.536,.301,.027,.023);
          radial(m.light,1.403,.494,.273,.017,.068);
          radial(m.brass,1.784,.009,.353,.009,.025);
          radial(m.timber,1.884,.006,.375,.009,.16);
          radial(m.brass,1.989,.009,.396,.009,.028);
        }
        post(m.stone,u,d,0,.508,1.32,1.386,32);
        post(m.beam,u,d,.505,.587,1.508,1.508,32);
        post(m.brass,u,d,.576,.605,1.228,1.228,32);
        post(m.ebony,u,d,.61,.625,1.212,1.212,24);
        for(let i=0;i<9;i++){
          const theta=i*TAU/9;
          p.plants.push([...at(u+.72*Math.sin(theta),.59,d+.72*Math.cos(theta)),.54]);
          flowers(detailing,u+1.014*Math.sin(theta),.623,d+1.014*Math.cos(theta),.83,i+3);
          if(!(i%3)){
            const x=u+.82*Math.sin(theta),z=d+.82*Math.cos(theta);
            post(m.brass,x,z,.622,.654,.082);
            post(m.light,x,z,.654,.661,.066);
            p.lights.push({level,point:at(x,.78,z),power:1.25});
          }
        }
        furniture(u,d,2.86,2.86);
        rug(.11,3.68,3.45,6.72,m.blue);
        for(const s of sides){
          const x=s*4.41;
          rug(x,5.14,4.12,3.53,s<0?m.madder:m.blue);
          sofa(x+s*1.28,5.14,s*Math.PI/2,2.79);
          cocktail(x,5.14);pendant(x,5.14,.63,1.26);
          plant(s*2.03,1.35,.96);
        }
        counter(-6.51,12.31,4.69);shelf(-6.32,14.21,3.42);
        nameplate(entryFrame(b,m,(x,h,z)=>at(-6.51-x,h,11.866-z),angle+Math.PI),'ASTAM',0,.568,0,.218);
        for(const a of [-7.85,-6.5,-5.15])pendant(a,12.31,.74,.84);
        for(const x of [-3,1.53,5.97]){dining(x,18.59);plant(x+1.52,19.84,.98);}
        for(const z of [12.2,15.82])dining(8.58,z);
        plant(-8.75,8.39,1.52);plant(10.16,9.25,1.31);
      }else{
        rug(0,3.59,7,3.62,m.madder);
        for(const x of [-2.03,2.03]){sofa(x,2.5,Math.PI);cocktail(x,3.94);pendant(x,3.94,.67,1.36);}
        for(const x of [-3,1.15,5.33]){shelf(x,19.56,2.92);sofa(x,18.64,0);pendant(x,17.51);}
        for(const z of [9.93,14.31]){
          rug(-6.98,z,4.1,3.67,m.blue);sofa(-8.24,z,-Math.PI/2);cocktail(-6.7,z);
          pendant(-6.7,z);plant(-8.25,z+1.65,1.06);
        }
        sofa(10.4,12.92,Math.PI/2,3.36);cocktail(8.74,12.87);
      }
      for(let i=0;i<p.ring.length-1;i++){
        const [a,c]=p.local(...p.ring[i]),theta=Math.atan2(a-u,c-d);
        const len=Math.hypot(a-u,c-d)-r;
        if(len>.5)box(m.timber,(a+u+r*Math.sin(theta))/2,level?2.91:2.79,(c+d+r*Math.cos(theta))/2,.184,level?.29:.203,len,theta);
      }
      continue;
    }

    if(id===7){
      for(let i=0;i<6;i++){
        const z=3.51+i*3.955,x=z*.106;
        dining(x-1.708,z,level?3:2);
        if(i!==4&&i!==3)dining(x+1.628,z,level?3:2);
        box(m.beam,x,2.78,z-1.37,6.47,.19,.16);
      }
      counter(2.73,25.51,4.31);plant(-2.5,1.28,.97);plant(2.65,1.28,.97);
    }else if(id===8){
      partition(-2.76,-.65,4.03);partition(.72,.98,4.03);
      woven(-1.7,3.91);
      rug(-.63,2.09,3.86,2.63,level?m.madder:m.blue);
      sofa(-2,2.28,-Math.PI/2,2.08);
      if(level)bed(-.6,6.91,1.86,m.madder);
      else{sofa(-.58,7.53);cocktail(-.58,6.34);shelf(2.21,8.14,1.95);}
      pendant(-.28,2.08);pendant(-.6,6.13);plant(2.36,1.18,.87);
    }else if(id===3){
      partition(-1.59,-1.42,3.1);partition(-5.56,-3.08,3.1);
      woven(-4.3,2.99);bed(-3.48,4.58,1.57,m.madder);
      rug(1.69,3.29,4.36,3.31);sofa(1.57,4.44);cocktail(1.57,3.12);
      shelf(4.39,5.37,1.79);pendant(1.67,3.05);pendant(-3.34,1.76);plant(4.82,1.13,1.07);
    }else if(id===2||id===14){
      const large=id===14;
      if(large){
        bed(-.32,5.71,1.55);shelf(1.79,6.49,1.55);
        sofa(-1.66,2.44,-Math.PI/2,1.95);pendant(.38,4.24);
      }else{
        bed(-2.17,2.32,1.28);bed(2.1,2.78,1.28,m.madder);
      }
      rug(0,2.01,1.42,2.97,m.blue);pendant(0,1.72);plant(large?1.93:3.24,.91,.75);
    }else if(id===9){
      bed(.21,4.056,1.71,m.madder);rug(.16,1.978,2.79,1.85,m.blue);
      plant(-1.65,2.05,.82);pendant(.16,1.88);
    }else if(id===10){
      rug(0,2.78,3.77,3.72);sofa(0,4.43,0,2.69,m.blue);cocktail(0,3.06);
      plant(-1.79,3.87,.92);plant(1.77,1.24,.79);pendant(0,3.06,.704,1.15);
    }else if(id==='services'){
      counter(-1.21,3.54,2.44);partition(-2.92,.31,4.91);partition(1.77,2.93,4.91);
      for(let i=0;i<8;i++){
        const x=(i-3.5)*.644;
        box(m.timber,x,1.118,8.31,.627,2.207,.645);
        box(m.brass,x+.182,1.07,7.967,.046,.207,.05);
        for(let k=0;k<3;k++)box(m.beam,x,1.79+.072*k,7.978,.33,.026,.027);
      }
      furniture(0,8.3,5.19,.689);
      box(m.timber,-.958,.447,6.54,2.64,.123,.45);
      for(const x of [-2.04,.1])box(m.beam,x,.216,6.54,.14,.424,.394);
      furniture(-.958,6.54,2.64,.45);
      for(let i=0;i<4;i++)soft(i%2?m.ivory:m.blue,-1.67,.56+i*.093,6.54,.792,.103,.396);
      plant(2.39,.82,.88);pendant(.2,2.54);pendant(.8,6.44);
    }else if(id===4){
      for(const s of sides)for(let i=0;i<3;i++){
        const z=2.61+i*2.53,x=z*.221+s*2.32;
        for(const u of [-.81,.81])box(m.timber,x+u,.73,z,.111,1.46,.111);
        for(const h of [.34,.79,1.26])box(m.beam,x,h,z,1.67,.103,.092);
        furniture(x,z,1.77,.115);
      }
      for(const z of [2.7,6.8])pendant(z*.22,z);
      counter(2.28,9.31,3.36);
    }else if(id===5){
      for(let layer=0;layer<3;layer++)for(let i=0;i<4-layer;i++){
        const x=(i-(3-layer)*.5)*.946;
        box(m.saffron,x,.343+layer*.632,3.588,.934,.615,1.267);
        for(let j=0;j<15;j++)box(j%2?m.linen:m.saffron,x,.063+layer*.632+j*.039,2.948,.933,.011,.01);
        for(const s of sides)box(m.beam,x+s*.252,.348+layer*.632,3.588,.024,.637,1.279);
      }
      furniture(0,3.588,3.76,1.28);pendant(0,1.5);
    }else if(id===6){
      counter(0,1.82,2.73);pendant(0,1.22);
    }else if(id===11){
      if(level===2){
        for(const s of sides){
          const x=.51+s*.475;
          post(m.bronze,x,.498,0,.087,.154,.142,16);
          post(m.bronze,x,.498,.07,1.145,.05);
          post(m.brass,x,.498,1.034,1.123,.078);
          rod(m.bronze,x,1.186,.32,x,1.186,.667,.088,.067,20);
          rod(m.brass,x,1.186,.279,x,1.186,.364,.103,.098,20);
          rod(m.glass,x,1.186,.266,x,1.186,.279,.086,.086,20);
          rod(m.brass,x,1.186,.652,x,1.186,.708,.079,.062,20);
          rod(m.ebony,x,1.186,.708,x,1.186,.779,.056,.056,20);
          furniture(x,.49,.14,.32);
        }
      }
    }
  }
}
