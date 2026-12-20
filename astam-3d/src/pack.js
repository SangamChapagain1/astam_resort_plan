import * as T from '../vendor/three.module.min.js';
import {RoundedBoxGeometry} from '../vendor/RoundedBoxGeometry.js';

// Fit a waxed-canvas day pack to the walking rig in its neutral pose.
export function fitPack(root,fabric){
  root.updateMatrixWorld(true);
  let spine;
  root.traverse(mesh=>{
    if(mesh.isBone&&/Spine2$/.test(mesh.name))spine=mesh;
    if(/hydration|webbing|buckles/i.test(mesh.material?.name))mesh.visible=false;
  });
  if(!spine)return;
  const pack=new T.Group();
  const p=spine.getWorldPosition(new T.Vector3());
  pack.position.set(p.x,p.y-.054,p.z-.127);
  root.add(pack);
  spine.attach(pack);
  const textile=(color,roughness=.82)=>new T.MeshStandardMaterial({color,roughness,map:fabric});
  const body=textile(0xf08540),trim=textile(0x4e4b43),web=textile(0x353636);
  const seam=new T.MeshStandardMaterial({color:0x5b3920,roughness:.82});
  const cord=new T.MeshStandardMaterial({color:0xe2bc7b,roughness:.66});
  const clasp=new T.MeshStandardMaterial({color:0x2d2f2e,metalness:.5,roughness:.3});
  const piece=(geo,mat,x,y,z)=>{
    const mesh=new T.Mesh(geo,mat);
    mesh.position.set(x,y,z);
    mesh.castShadow=mesh.receiveShadow=true;
    pack.add(mesh);
    return mesh;
  };
  const pad=(mat,x,y,z,w,h,d,r)=>piece(new RoundedBoxGeometry(w,h,d,3,r),mat,x,y,z);
  const tube=(mat,r,points)=>{
    const curve=new T.CatmullRomCurve3(points.map(q=>new T.Vector3(...q)));
    return piece(new T.TubeGeometry(curve,22,r,7),mat,0,0,0);
  };
  pad(trim,0,0,-.062,.317,.438,.148,.063);
  pad(body,0,.01,-.098,.295,.422,.168,.071);
  pad(trim,0,-.146,-.102,.297,.121,.17,.046);
  pad(body,0,-.053,-.177,.23,.219,.063,.032);
  pad(body,0,.143,-.132,.302,.14,.139,.058);
  tube(web,.01,[[-.062,.17,-.078],[-.037,.248,-.078],[.033,.248,-.078],[.062,.17,-.078]]);
  tube(seam,.004,[[-.11,-.113,-.195],[-.106,.015,-.202],[-.081,.041,-.207],
    [0,.045,-.207],[.089,.041,-.207],[.106,.015,-.202],[.11,-.113,-.195]]);
  for(const sign of [-1,1]){
    const x=sign*.111;
    tube(web,.018,[[x,.054,-.065],[x,.211,.018],[x,.245,.114],[x,.205,.222],[x,.07,.284],
      [x,-.159,.233],[x,-.172,.107],[x,-.115,-.063]]);
    pad(trim,sign*.152,-.082,-.085,.052,.164,.116,.018);
    pad(web,sign*.087,.085,-.205,.023,.151,.009,.003);
    pad(clasp,sign*.087,.071,-.212,.038,.038,.018,.005);
    pad(cord,sign*.087,.073,-.221,.019,.005,.003,.001);
    for(const h of [-.10,-.052,-.004])pad(web,sign*.087,h,-.21,.018,.012,.008,.002);
    tube(cord,.0023,[[x*.78,-.11,-.215],[-x*.78,-.054,-.216],[x*.78,-.005,-.214]]);
  }
  const flask=new T.MeshStandardMaterial({color:0x7f9792,metalness:.33,roughness:.42});
  piece(new T.CylinderGeometry(.035,.033,.114,20),flask,-.153,.018,-.08);
  piece(new T.CylinderGeometry(.031,.035,.025,20),clasp,-.153,.083,-.08);
  pad(trim,0,.147,-.202,.07,.035,.006,.002);
  for(const s of [-1,1])tube(cord,.0021,[[s*.018,.14,-.207],[0,.156,-.207]]);
}
