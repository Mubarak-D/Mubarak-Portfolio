// Liquid glass blob: MeshPhysicalMaterial (transmission + dispersion + iridescence)
// with simplex-noise vertex displacement injected via onBeforeCompile.
// Lives in a fixed canvas outside the Barba container, so it persists across pages
// and morphs between per-page "states".
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;
  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
uniform float uTime; uniform float uAmp; uniform float uFreq;
vec3 disp(vec3 p){
  vec3 n=normalize(p);
  float d=snoise(n*uFreq+vec3(uTime*.22,uTime*.17,-uTime*.12))*uAmp;
  d+=snoise(n*uFreq*1.9-uTime*.3)*uAmp*.18;
  return p+n*d;
}
`;

// per-page placement (x, y, scale) for desktop; mobile collapses x
const STATES = {
  home: { x: 2.35, y: 0.45, s: 1.05 },
  work: { x: 2.6, y: 1.1, s: 0.55 },
  about: { x: 0.05, y: -0.8, s: 0.4, dockNarrow: true }, // phone hero is all text: start docked,
};

export function initGL(canvas, { reduce = false } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch {
    canvas.remove();
    return null;
  }
  const mobile = matchMedia('(max-width: 767px)').matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;

  const scene = new THREE.Scene();
  // soft lit backdrop: graphite gradient with a warm and a cool glow (matches --bg)
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = bgCanvas.height = 512;
  const bg = bgCanvas.getContext('2d');
  const lin = bg.createLinearGradient(0, 0, 0, 512);
  lin.addColorStop(0, '#20242c');
  lin.addColorStop(1, '#191c22');
  bg.fillStyle = lin;
  bg.fillRect(0, 0, 512, 512);
  for (const [x, y, r, c] of [[430, 60, 360, 'rgba(255,107,61,.16)'], [40, 470, 380, 'rgba(130,150,205,.13)']]) {
    const rg = bg.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, c);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    bg.fillStyle = rg;
    bg.fillRect(0, 0, 512, 512);
  }
  const bgTex = new THREE.CanvasTexture(bgCanvas);
  bgTex.colorSpace = THREE.SRGBColorSpace;
  scene.background = bgTex;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 1.25;

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0, 9);

  // Backdrop the glass refracts: soft accent bands on a plane behind the blob.
  const bandCanvas = document.createElement('canvas');
  bandCanvas.width = bandCanvas.height = 1024;
  const g = bandCanvas.getContext('2d');
  for (let i = 0; i < 14; i++) {
    const x = (i / 14) * 1024;
    const grad = g.createLinearGradient(x, 0, x + 40, 0);
    const accent = i % 3 === 0;
    const c = accent ? '255,107,61' : '236,235,230';
    grad.addColorStop(0, `rgba(${c},0)`);
    grad.addColorStop(0.5, `rgba(${c},${accent ? 0.5 : 0.08})`);
    grad.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = grad;
    g.fillRect(x, 0, 40, 1024);
  }
  // fade the bands out radially so they only exist around (and through) the blob
  g.globalCompositeOperation = 'destination-in';
  const mask = g.createRadialGradient(512, 512, 80, 512, 512, 512);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(0.35, 'rgba(0,0,0,.3)');
  mask.addColorStop(0.7, 'rgba(0,0,0,0)');
  g.fillStyle = mask;
  g.fillRect(0, 0, 1024, 1024);
  const bandTex = new THREE.CanvasTexture(bandCanvas);
  bandTex.colorSpace = THREE.SRGBColorSpace;
  const bands = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.MeshBasicMaterial({ map: bandTex, transparent: true, opacity: 0 })
  );
  bands.position.z = -3.2;

  // Orbiting satellites: one accent, two chrome. They read through the glass.
  const orbit = new THREE.Group();
  const accentMat = new THREE.MeshStandardMaterial({ color: '#ff6b3d', emissive: '#ff6b3d', emissiveIntensity: 1.4, roughness: 0.35 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#d9d9de', metalness: 1, roughness: 0.12 });
  const sats = [
    [new THREE.Mesh(new THREE.SphereGeometry(0.16, 32, 32), accentMat), 2.1, 0.0],
    [new THREE.Mesh(new THREE.SphereGeometry(0.09, 32, 32), chromeMat), 2.5, 2.1],
    [new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 24, 64), chromeMat), 1.9, 4.2],
  ];
  // satellites are placed once and stay put
  for (const [m, r, a] of sats) {
    m.position.set(Math.cos(a) * r, Math.sin(a * 1.3) * 0.5, Math.sin(a) * r);
    m.rotation.x = a;
    orbit.add(m);
  }
  orbit.rotation.set(0.5, 0, 0.25);

  const uniforms = { uTime: { value: 0 }, uAmp: { value: 0.2 }, uFreq: { value: 0.85 } };
  const mat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.06,
    transmission: 1,
    thickness: 1.8,
    ior: 1.45,
    dispersion: 6,
    iridescence: 1,
    iridescenceIOR: 1.25,
    iridescenceThicknessRange: [120, 720],
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    attenuationColor: new THREE.Color('#ffe2d4'),
    attenuationDistance: 3.5,
  });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace(
        '#include <beginnormal_vertex>',
        `vec3 dp0 = disp(position);
         vec3 nn = normalize(position);
         vec3 tt = normalize(cross(nn, abs(nn.y) > .99 ? vec3(1.,0.,0.) : vec3(0.,1.,0.)));
         vec3 bb = cross(nn, tt);
         vec3 dp1 = disp(position + tt * .015);
         vec3 dp2 = disp(position + bb * .015);
         vec3 objectNormal = normalize(cross(dp1 - dp0, dp2 - dp0));
         if (dot(objectNormal, nn) < 0.) objectNormal = -objectNormal;`
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = dp0;');
  };
  const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(1.35, mobile ? 40 : 72), mat);

  const rig = new THREE.Group();
  rig.add(blob, orbit);
  scene.add(bands, rig);

  const key = new THREE.DirectionalLight('#ffffff', 1.4);
  key.position.set(3, 4, 5);
  const rim = new THREE.PointLight('#ff6b3d', 18, 12);
  rim.position.set(-3, -1.5, 1.5);
  scene.add(key, rim);

  const target = { x: 0, y: 0, s: 1, amp: 0.1 };
  const cur = { x: 0, y: 0, s: 0.001, rx: 0, ry: 0 };
  const pointer = { x: 0, y: 0, lx: 0, ly: 0 };
  let scrollP = 0;
  let screens = 0; // viewports scrolled
  let pulseV = 0;
  let spinV = 0; // tap impulse, decays
  let spin = 0;
  let stateName = 'home';
  let introduced = false;
  let wasIdle = false;

  function setState(name, silent) {
    stateName = STATES[name] ? name : 'home';
    const s = STATES[stateName];
    const narrow = innerWidth < 768;
    target.x = narrow ? 0.15 : s.x * Math.min(1, camera.aspect / 1.6);
    target.y = narrow ? 1.5 : s.y;
    target.s = narrow ? s.s * 0.54 : s.s;
    if (!silent) pulse();
  }
  const pulse = (strength = 1) => (pulseV = Math.max(pulseV, strength));

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    setState(stateName, true);
    wasIdle = false; // setSize clears the canvas: the loop redraws once even if the blob is hidden
    if (reduce) render(0);
  }

  addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = -(e.clientY / innerHeight) * 2 + 1;
  });
  addEventListener('resize', resize);

  function render(dt) {
    const t = (uniforms.uTime.value += dt * 0.3); // calm: slow the liquid
    // pointer velocity drives extra "liquid" agitation
    const speed = Math.min(1, Math.hypot(pointer.x - pointer.lx, pointer.y - pointer.ly) * 12);
    pointer.lx = pointer.x;
    pointer.ly = pointer.y;
    pulseV *= Math.pow(0.03, dt);
    spinV *= Math.pow(0.08, dt);
    spin += spinV * dt;

    const k = dt ? 1 - Math.pow(0.0025, dt) : 1; // frame-rate independent ease; dt 0 (reduced motion) snaps
    uniforms.uAmp.value += (target.amp + speed * 0.02 + pulseV * 0.25 - uniforms.uAmp.value) * k;
    uniforms.uFreq.value = 0.85 + pulseV * 0.25;

    // once past the hero: desktop docks it to the right edge as a small companion;
    // phones have no spare edge, so it floats up and shrinks away, leaving the copy clean
    const edgeX = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z * camera.aspect * 0.9;
    const narrow = innerWidth < 768;
    const dock = narrow && STATES[stateName].dockNarrow ? 1 : THREE.MathUtils.smoothstep(screens, narrow ? 0.05 : 0.15, narrow ? 0.6 : 0.9);
    const tx = narrow ? target.x : THREE.MathUtils.lerp(target.x, edgeX, dock);
    const ty = THREE.MathUtils.lerp(target.y, narrow ? target.y + 1.6 : -0.4, dock);
    cur.x += (tx + pointer.x * 0.06 - cur.x) * k * 0.8;
    cur.y += (ty + pointer.y * 0.05 - cur.y) * k * 0.8;
    const sTarget = introduced ? THREE.MathUtils.lerp(target.s, narrow ? 0 : 0.42, dock) * (1 + pulseV * 0.18) : 0.001;
    cur.s += (sTarget - cur.s) * k * (narrow ? 1 : 0.6);
    const bandsTo = introduced ? (narrow ? 1 - dock : 1) : 0;
    // hidden on a phone: stop drawing (the transmission pass is the costly part); canvas keeps the last frame
    const idle = cur.s < 0.004 && sTarget < 0.004 && bands.material.opacity < 0.01 && bandsTo === 0;
    if (idle && wasIdle) return;
    wasIdle = idle;
    cur.rx += (-pointer.y * 0.12 - cur.rx) * k;
    cur.ry += (pointer.x * 0.15 - cur.ry) * k;

    rig.position.set(cur.x, cur.y, 0);
    rig.scale.setScalar(Math.max(cur.s, 0.001));
    blob.rotation.set(cur.rx + t * 0.05 + spin * 0.3, cur.ry + t * 0.08 + spin, 0);
    bands.position.set(cur.x * 0.6, cur.y * 0.6, -3.2);
    bands.material.opacity += (bandsTo - bands.material.opacity) * k * (narrow ? 0.8 : 0.3);

    renderer.render(scene, camera);
  }

  let t0 = performance.now();
  let raf = 0;
  function loop(now) {
    render(Math.min((now - t0) / 1000, 1 / 20));
    t0 = now;
    raf = requestAnimationFrame(loop);
  }
  document.addEventListener('visibilitychange', () => {
    if (reduce) return;
    cancelAnimationFrame(raf);
    if (!document.hidden) {
      t0 = performance.now();
      raf = requestAnimationFrame(loop);
    }
  });

  resize();
  if (reduce) {
    introduced = true;
    Object.assign(cur, { x: target.x, y: target.y, s: target.s });
    bands.material.opacity = 1;
    uniforms.uAmp.value = 0.1;
    render(0);
  } else {
    raf = requestAnimationFrame(loop);
  }

  // ray vs. bounding sphere: cheap enough for every pointermove (a mesh raycast would test ~100k triangles)
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hitSphere = new THREE.Sphere();
  function hits(x, y) {
    if (!introduced) return false;
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    hitSphere.set(rig.position, 1.35 * cur.s);
    return ray.ray.intersectsSphere(hitSphere);
  }

  return {
    hits,
    poke() {
      pulse(1.5);
      spinV += 7;
      if (reduce) render(0);
    },
    setState,
    pulse,
    intro() {
      introduced = true;
      pulse(1.2);
    },
    setScroll(p, scr = 0) {
      scrollP = p;
      screens = scr;
      if (reduce) render(0);
    },
  };
}
