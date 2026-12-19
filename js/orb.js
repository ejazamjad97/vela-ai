import * as THREE from 'three';

const noise = /* glsl */`
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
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
}`;

export function createOrb(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 100);
  camera.position.z = 8;

  const uniforms = {
    uTime: { value: 0 }, uAmp: { value: 0.22 }, uEnergy: { value: 0 },
    uA: { value: new THREE.Color('#7b5cff') }, uB: { value: new THREE.Color('#5ef2ff') }, uC: { value: new THREE.Color('#ff5ec8') },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true,
    vertexShader: noise + /* glsl */`
      uniform float uTime, uAmp, uEnergy;
      varying vec3 vN; varying vec3 vV; varying float vD;
      void main(){
        vec3 p = position;
        float t = uTime * (0.35 + uEnergy * 0.9);
        float n = snoise(p * 0.85 + vec3(t)) * 0.8 + snoise(p * 2.1 - vec3(t * 1.3)) * 0.2;
        float d = n * (uAmp + uEnergy * 0.25);
        p += normal * d;
        vD = n;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uA, uB, uC; uniform float uTime, uEnergy;
      varying vec3 vN; varying vec3 vV; varying float vD;
      void main(){
        float fres = pow(1.0 - max(dot(vN, vV), 0.0), 2.2);
        float band = 0.5 + 0.5 * sin(vD * 4.0 + uTime * 0.6 + vN.y * 3.0);
        vec3 col = mix(uA, uB, band);
        col = mix(col, uC, smoothstep(0.35, 1.0, vD) * 0.6);
        col *= 0.28 + 0.6 * (1.0 - fres * 0.3);
        float spec = pow(max(dot(reflect(-vV, vN), normalize(vec3(-0.4, 0.7, 0.6))), 0.0), 40.0);
        col += spec * 0.9;
        col += fres * mix(uB, vec3(1.0), 0.4) * (1.4 + uEnergy);
        float core = pow(max(dot(vN, vV), 0.0), 6.0);
        col += core * vec3(0.9, 0.95, 1.0) * (0.25 + uEnergy * 0.5);
        gl_FragColor = vec4(col, 0.92);
      }`,
  });
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 96), mat);
  const group = new THREE.Group(); group.add(orb); scene.add(group);

  // halo
  const hc = document.createElement('canvas'); hc.width = hc.height = 256;
  const g = hc.getContext('2d'); const rg = g.createRadialGradient(128, 128, 20, 128, 128, 128);
  rg.addColorStop(0, 'rgba(140,120,255,.55)'); rg.addColorStop(.45, 'rgba(94,242,255,.18)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 256, 256);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(hc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(6, 6, 1); halo.position.z = -0.5; group.add(halo);

  // orbiting particle rings
  const ringPts = [];
  for (let r = 0; r < 3; r++) {
    const n = 220, pos = new Float32Array(n * 3);
    const R = 1.9 + r * 0.38;
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; const j = (Math.random() - .5) * 0.08; pos[i * 3] = Math.cos(a) * (R + j); pos[i * 3 + 1] = (Math.random() - .5) * 0.05; pos[i * 3 + 2] = Math.sin(a) * (R + j); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.028, color: [0x9ff6ff, 0xb8a6ff, 0xff9ee0][r], transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
    pts.rotation.x = [1.15, 1.35, 0.9][r]; pts.rotation.z = [0.3, -0.5, 0.9][r];
    group.add(pts); ringPts.push(pts);
  }

  const state = { x: 1.7, y: 0, s: 1, o: 1, energy: 0, targetEnergy: 0 };
  const target = { ...state };
  const mouse = { x: 0, y: 0 };
  addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth - .5; mouse.y = e.clientY / innerHeight - .5; });
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

  const clock = new THREE.Clock();
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05); const t = clock.elapsedTime;
    const k = 1 - Math.pow(0.003, dt);
    for (const p of ['x', 'y', 's', 'o']) state[p] += (target[p] - state[p]) * k;
    state.energy += (state.targetEnergy - state.energy) * (1 - Math.pow(0.02, dt));
    uniforms.uTime.value = t; uniforms.uEnergy.value = state.energy;
    group.position.set(state.x + mouse.x * 0.3, state.y - mouse.y * 0.2 + Math.sin(t * 0.7) * 0.06, 0);
    group.scale.setScalar(state.s * (1 + state.energy * 0.06));
    orb.rotation.y = t * 0.12; orb.rotation.x = Math.sin(t * 0.2) * 0.2;
    ringPts.forEach((r, i) => { r.rotation.y = t * (0.08 + i * 0.05) * (i % 2 ? -1 : 1); r.material.opacity = 0.75 * state.o; });
    mat.uniforms.uAmp.value = 0.15; mat.opacity = state.o;
    halo.material.opacity = state.o * (0.9 + state.energy * 0.4);
    renderer.domElement.style.opacity = state.o.toFixed(3);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  frame();
  return {
    setTarget(o) { Object.assign(target, o); },
    setEnergy(v) { state.targetEnergy = v; },
    snap() { Object.assign(state, target); },
  };
}
