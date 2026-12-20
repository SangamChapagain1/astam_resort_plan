import {GLTFLoader} from '../vendor/jsm/loaders/GLTFLoader.js';

// Motion-captured Rocketbox hikers (MIT). Walk clips are played in place and their
// stride is measured, so the feet move at exactly the treadmill's speed.
// Phase of maximum left-foot lead, measured on the Harbor avatar's captured clips.
const HARBOR_PHASE = {walkSlow:.30,walk:.27,walkFast:.28,jog:.27,run:.28,runFast:.23};
const loader = new GLTFLoader();

function boneNamed(root, suffix) {
  let found = null;
  root.traverse(node => {
    if (!found && node.isBone && node.name.endsWith(suffix)) found = node;
  });
  return found;
}

// Remove the clip's forward travel from the pelvis and report the stride in model space.
function extractStride(T, clip, pelvis) {
  const track = clip.tracks.find(t => t.name === `${pelvis.name}.position`);
  if (!track) return {stride: 0, direction: new T.Vector3(0, 0, 1)};
  const v = track.values, n = track.times.length, duration = clip.duration || track.times[n - 1];
  const drift = new T.Vector3(v[(n - 1) * 3] - v[0], v[(n - 1) * 3 + 1] - v[1], v[(n - 1) * 3 + 2] - v[2]);
  for (let i = 0; i < n; i++) {
    const k = track.times[i] / duration;
    v[i * 3] -= drift.x * k;
    v[i * 3 + 1] -= drift.y * k;
    v[i * 3 + 2] -= drift.z * k;
  }
  const parent = pelvis.parent;
  parent.updateWorldMatrix(true, false);
  const world = drift.clone().transformDirection(parent.matrixWorld).multiplyScalar(drift.length() * parent.getWorldScale(new T.Vector3()).x);
  return {stride: world.length(), direction: world.clone().normalize()};
}

export async function loadRealHiker(T, url) {
  const gltf = await loader.loadAsync(url);
  const object = new T.Group();
  const model = gltf.scene;
  object.add(model);
  object.updateMatrixWorld(true);

  model.traverse(node => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      material.metalness = 0;
      if (/opacity/i.test(material.name)) {
        material.transparent = false;
        material.alphaTest = .42;
        material.alphaToCoverage = true;
        material.side = T.DoubleSide;
        material.roughness = .7;
      } else if (/head/i.test(material.name)) {
        material.roughness = .58;
      } else {
        material.roughness = .82;
      }
      material.envMapIntensity = .9;
    }
  });

  const pelvis = boneNamed(model, 'Pelvis');
  const clips = Object.fromEntries(gltf.animations.map(clip => [clip.name, clip]));
  const clipNames = Object.keys(HARBOR_PHASE);
  const gaits = clipNames.filter(name => clips[name]).map(name => {
    const {stride, direction} = extractStride(T, clips[name], pelvis);
    return {name, clip: clips[name], stride, speed: stride / clips[name].duration, direction};
  }).sort((a, b) => a.speed - b.speed);

  // Face the model down +Z, the direction the trail code points hikers.
  const heading = gaits[0]?.direction ?? new T.Vector3(0, 0, 1);
  model.rotation.y = -Math.atan2(heading.x, heading.z);
  object.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(model);
  model.position.y = -box.min.y;
  object.updateMatrixWorld(true);

  const mixer = new T.AnimationMixer(model);
  const actions = gaits.map(g => {
    const action = mixer.clipAction(g.clip);
    action.play();
    action.timeScale = 0;
    action.setEffectiveWeight(0);
    return {...g, action};
  });
  const idle = clips.idle ? mixer.clipAction(clips.idle) : null;
  if (idle) idle.play();

  let phase = 0, moving = 0, animationSpeed = 0;
  function update(time = 0, mph = 0, dt = 1 / 60, grade = 0) {
    dt = Math.min(.1, Math.max(0, Number(dt) || 0));
    const speed = Math.max(0, Number(mph) || 0) * .44704;
    moving = T.MathUtils.damp(moving, speed > .05 ? 1 : 0, 6, dt);
    // Ease pose changes after a pace step. Phase still advances by actual travel.
    animationSpeed = T.MathUtils.damp(animationSpeed,speed,8,dt);
    let lower = 0, upper = 0, mix = 0;
    if (actions.length > 1) {
      while (upper < actions.length - 1 && actions[upper].speed < animationSpeed) upper++;
      lower = Math.max(0, upper - 1);
      if (lower !== upper) {
        const start = actions[lower].speed, end = actions[upper].speed;
        mix = T.MathUtils.smoothstep(animationSpeed,start,end);
      }
    }
    const stride = actions.length ? T.MathUtils.lerp(actions[lower].stride,actions[upper].stride,mix) : 1;
    phase = (phase + dt * speed * (1+Math.min(.135,Math.abs(grade)*.32)) / Math.max(.3, stride)) % 1;
    actions.forEach((gait, i) => {
      const weight = i === lower ? 1 - mix : i === upper ? mix : 0;
      const alignment = HARBOR_PHASE[gait.name] ?? 0;
      gait.action.setEffectiveWeight(weight * moving);
      gait.action.time = ((phase+alignment)%1)*gait.clip.duration;
    });
    idle?.setEffectiveWeight(1 - moving);
    mixer.update(dt);
  }
  update(0, 0, 0);
  return {object, update, gaits: actions.map(({name, stride, speed}) => ({name, stride, speed}))};
}
