import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  PointsMaterial,
  RepeatWrapping,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  ImageBitmapLoader,
  Texture,
  Vector3,
  WebGLRenderer,
} from "three";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import { Water } from "three/examples/jsm/objects/Water.js";
import { buildShip } from "./ship";

/**
 * Hero 3D: ท้องฟ้า (Sky) + ทะเลสะท้อนแสง (Water) + เกาะไทร์ + เรือฟินิเชียน (hippos) + ตัวอักษร 22 ตัวลอยวน
 * - กดตัวอักษร = อ่านชื่อทันที (public/audio/letters) + ส่ง event "pho:hero-letter" ให้ Hero3D ขึ้นชื่อ
 * - เมาส์/นิ้วขยับ = มุมกล้องเอียงตาม · เลื่อนหน้าลง = กล้องลอยขึ้น
 * - หยุดวาดเมื่อ hero พ้นจอ (setActive) · ผู้ใช้ตั้งลดการเคลื่อนไหว = วาดภาพนิ่ง
 *
 * three.js ล้วน (ไม่ใช้ React Three Fiber): import เฉพาะคลาสที่ใช้ bundle จึงเล็กลงราวครึ่งหนึ่ง
 * ค่าที่ R3F ตั้งให้เดิมถูกตั้งเองที่นี่: ACES tone mapping, sRGB output, dpr 1-1.75, กล้อง fov 45
 */

/** คลื่นสำหรับให้เรือโคลง (Water ไม่ขยับ vertex จึงใช้สูตรนี้แยก) */
function swell(t: number) {
  return { y: 0.06 * Math.sin(t * 0.9) + 0.03 * Math.sin(t * 1.7), roll: 0.045 * Math.sin(t * 0.8), pitch: 0.03 * Math.sin(t * 0.6 + 1) };
}

function buildCoast() {
  const mat = new MeshStandardMaterial({ color: "#2a1626", roughness: 1 });
  const g = new Group();
  g.position.set(-26, -0.45, -115);
  g.scale.setScalar(0.8);
  // เกาะ
  const island = new Mesh(new SphereGeometry(1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat);
  island.position.set(-3, 0, 0);
  island.scale.set(11, 0.9, 3);
  g.add(island);
  // กำแพงเมืองและหอคอย
  for (let i = 0; i < 14; i++) {
    const t = { x: -9 + i * 1.1 + Math.sin(i * 7) * 0.3, h: 0.6 + ((i * 37) % 10) / 9, w: 0.45 + ((i * 13) % 5) / 12 };
    const m = new Mesh(new BoxGeometry(t.w, t.h, 1.2), mat);
    m.position.set(t.x, 0.9 + t.h / 2, 0);
    g.add(m);
  }
  const wall = new Mesh(new BoxGeometry(16, 0.5, 1), mat);
  wall.position.set(-3, 1.1, 0.2);
  g.add(wall);
  // ภูเขาเลบานอนไกลออกไป
  const mtn = new Mesh(new SphereGeometry(1, 32, 8, 0, Math.PI * 2, 0, Math.PI / 2), new MeshStandardMaterial({ color: "#3d1d33", roughness: 1 }));
  mtn.position.set(60, 0, -40);
  mtn.scale.set(55, 4.5, 12);
  g.add(mtn);
  return g;
}

/** ละอองแสงสีทองลอยเหนือน้ำ */
function buildMotes() {
  const n = 260;
  const a = new Float32Array(n * 3);
  // สุ่มแบบกำหนดค่า (render ซ้ำได้ผลเดิม)
  const rnd = (k: number) => {
    const x = Math.sin(k * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };
  for (let i = 0; i < n; i++) {
    a[i * 3] = (rnd(i * 3 + 1) - 0.5) * 30;
    a[i * 3 + 1] = rnd(i * 3 + 2) * 5;
    a[i * 3 + 2] = -rnd(i * 3 + 3) * 30 + 4;
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(a, 3));
  return new Points(g, new PointsMaterial({ color: "#ffd59a", size: 0.05, transparent: true, opacity: 0.7, depthWrite: false, blending: AdditiveBlending }));
}

export type CoreOpts = {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  width: number;
  height: number;
  dpr: number;
  reduced: boolean;
  normalsUrl: string;
  onReady: () => void;
  /** ตำแหน่งตัวอักษรบนจอ [x, y, r] ต่อตัว (NDC: x,y -1..1, r เทียบครึ่งความสูงจอ) ให้ฝั่งหน้าเว็บ hit test เอง */
  onHits: (hits: Float32Array) => void;
};

export type SeaCore = {
  setActive: (on: boolean) => void;
  resize: (w: number, h: number) => void;
  setPointer: (x: number, y: number) => void;
  setScroll: (s: number) => void;
  setHover: (i: number) => void;
  bump: (i: number) => void;
  setGlyphs: (images: (HTMLCanvasElement | ImageBitmap)[]) => void;
  dispose: () => void;
};

/**
 * แกนฉาก 3D ไม่แตะ DOM: รันได้ทั้งบน main thread (canvas ปกติ) และใน Web Worker (OffscreenCanvas)
 * event/ขนาด/scroll ส่งเข้ามาจากฝั่งหน้าเว็บ (seaHost.ts)
 */
export function createSeaCore(o: CoreOpts): SeaCore {
  const { reduced } = o;
  let looping = false;
  let pending = 0;
  let disposed = false;
  let started = false;
  let activeWanted = true;
  const raf: (cb: FrameRequestCallback) => number = (cb) => self.requestAnimationFrame(cb);
  const renderer = new WebGLRenderer({ canvas: o.canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.4;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setPixelRatio(o.dpr);

  const scene = new Scene();
  scene.fog = new Fog("#7a3a48", 25, 140);
  const camera = new PerspectiveCamera(45, 1, 0.1, 1000);
  camera.position.set(0, 1.7, 7.5);
  camera.lookAt(0, 0, 0);

  const sun = new Vector3().setFromSphericalCoords(1, MathUtils.degToRad(88.6), MathUtils.degToRad(178));
  scene.add(new HemisphereLight("#ffc98f", "#2a1630", 0.55));
  const sunLight = new DirectionalLight("#ffb877", 2.2);
  sunLight.position.set(sun.x * 40, sun.y * 40 + 6, sun.z * 40);
  scene.add(sunLight);
  const fill = new DirectionalLight("#ffe2c4", 1.3);
  fill.position.set(3, 5, 10);
  scene.add(fill);

  const sky = new Sky();
  sky.scale.setScalar(450);
  const su = sky.material.uniforms;
  su.turbidity.value = 10;
  su.rayleigh.value = 3.4;
  su.mieCoefficient.value = 0.006;
  su.mieDirectionalG.value = 0.86;
  su.sunPosition.value.copy(sun);
  scene.add(sky);

  // normal map โหลดเป็น ImageBitmap (ใช้ได้ทั้งใน worker และหน้าเว็บ)
  const normals = new Texture();
  normals.wrapS = normals.wrapT = RepeatWrapping;
  new ImageBitmapLoader().setOptions({ imageOrientation: "flipY" }).load(o.normalsUrl, (bmp) => {
    if (disposed) return;
    normals.image = bmp;
    normals.needsUpdate = true;
    requestRender();
  });
  const water = new Water(new PlaneGeometry(600, 600), {
    textureWidth: 512,
    textureHeight: 512,
    waterNormals: normals,
    sunDirection: sun.clone().normalize(),
    sunColor: 0xffd29a,
    waterColor: 0x1d1a2c,
    distortionScale: 2.6,
    fog: true,
  });
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.45;
  scene.add(water);

  scene.add(buildCoast());
  const motes = buildMotes();
  scene.add(motes);

  const stage = new Group();
  scene.add(stage);
  const shipWrap = new Group();
  shipWrap.position.set(0, -0.38, -1.8);
  shipWrap.rotation.y = -1.15;
  shipWrap.scale.setScalar(0.78);
  const ship = buildShip();
  shipWrap.add(ship.root);
  stage.add(shipWrap);

  const glyphGroup = new Group();
  stage.add(glyphGroup);
  const sprites: Sprite[] = [];
  const bumpAt: number[] = [];
  let hover = -1;
  let n = 0;
  const setGlyphs = (images: (HTMLCanvasElement | ImageBitmap)[]) => {
    if (disposed || sprites.length) return;
    n = images.length;
    images.forEach((img, i) => {
      let tex: Texture;
      if (typeof ImageBitmap !== "undefined" && img instanceof ImageBitmap) {
        // ImageBitmap สร้างแบบกลับแนวตั้งมาแล้ว (WebGL ไม่ flipY ให้ ImageBitmap)
        tex = new Texture(img);
        tex.flipY = false;
        tex.needsUpdate = true;
      } else {
        tex = new CanvasTexture(img as HTMLCanvasElement);
      }
      tex.colorSpace = SRGBColorSpace;
      const s = new Sprite(new SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
      s.scale.set(0.72, 0.72, 1);
      sprites.push(s);
      glyphGroup.add(s);
    });
    requestRender();
  };

  const pointer = { x: 0, y: 0 };
  let scroll = 0;
  let width = 1;
  let height = 1;
  const resize = (w: number, h: number) => {
    width = Math.max(1, w);
    height = Math.max(1, h);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    requestRender();
  };
  resize(o.width, o.height);

  // ตำแหน่งตัวอักษรบนจอ ส่งให้หน้าเว็บ hit test (กดแล้วเสียงเล่นได้ทันทีใน event ของผู้ใช้)
  const tmp = new Vector3();
  const camPos = new Vector3();
  const sendHits = () => {
    if (!sprites.length) return;
    const out = new Float32Array(sprites.length * 3);
    const tanHalf = Math.tan(MathUtils.degToRad(camera.fov / 2));
    camera.getWorldPosition(camPos);
    sprites.forEach((sp, i) => {
      sp.getWorldPosition(tmp);
      const dist = tmp.distanceTo(camPos);
      tmp.project(camera);
      out[i * 3] = tmp.x;
      out[i * 3 + 1] = tmp.y;
      out[i * 3 + 2] = tmp.z < 1 ? (sp.scale.x * 0.5) / (dist * tanHalf) : 0;
    });
    o.onHits(out);
  };

  const start = performance.now();
  let last = start;
  const frame = () => {
    const now = performance.now();
    const t = (now - start) / 1000;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;

    if (!reduced) water.material.uniforms.time.value += dt * 0.45;
    if (!reduced) motes.rotation.y = Math.sin(t * 0.05) * 0.2;

    const s = swell(reduced ? 0 : t);
    shipWrap.position.y = -0.38 + s.y;
    shipWrap.rotation.x = s.roll;
    shipWrap.rotation.z = s.pitch;
    ship.update(t);

    const gt = reduced ? 0 : t;
    glyphGroup.rotation.y = gt * 0.06;
    sprites.forEach((sp, i) => {
      const a = (i / n) * Math.PI * 2;
      const r = 4.2 + 0.6 * Math.sin(i * 1.7);
      sp.position.set(Math.cos(a) * r, 1.3 + 0.9 * Math.sin(i * 2.3) + 0.25 * Math.sin(gt * 0.9 + i), Math.sin(a) * r - 1.5);
      const since = (now - (bumpAt[i] ?? -1e9)) / 600;
      const pop = since < 1 ? Math.sin(since * Math.PI) * 0.9 : 0;
      const target = (hover === i ? 1.25 : 0.72) + pop;
      const k = sp.scale.x + (target - sp.scale.x) * 0.15;
      sp.scale.set(k, k, 1);
    });

    const aspect = width / height;
    const sx = aspect > 1.2 ? Math.min(3.2, (aspect - 1) * 2.6) : 0;
    const sz = aspect > 1.2 ? 0 : -2.5;
    stage.position.x += (sx - stage.position.x) * 0.2;
    stage.position.z += (sz - stage.position.z) * 0.2;

    const tx = reduced ? 0 : pointer.x * 0.9;
    const ty = 1.7 + (reduced ? 0 : pointer.y * 0.35) + scroll * 2.2;
    camera.position.x += (tx - camera.position.x) * 0.05;
    camera.position.y += (ty - camera.position.y) * 0.05;
    camera.lookAt(0, 0.9 + scroll * 0.6, -4);

    renderer.render(scene, camera);
    sendHits();
  };

  function requestRender() {
    if (looping || pending || disposed || !started) return;
    pending = raf(() => {
      pending = 0;
      frame();
    });
  }
  const setActive = (on: boolean) => {
    activeWanted = on;
    if (!started) return;
    const want = on && !reduced;
    if (want === looping) return;
    looping = want;
    renderer.setAnimationLoop(want ? frame : null);
    if (!want) requestRender();
  };

  const firstFrame = () => {
    if (started || disposed) return;
    started = true;
    raf(() => {
      frame();
      raf(() => o.onReady());
      setActive(activeWanted);
    });
  };
  renderer.compileAsync(scene, camera).then(firstFrame, firstFrame);

  const dispose = () => {
    disposed = true;
    renderer.setAnimationLoop(null);
    if (pending) self.cancelAnimationFrame(pending);
    scene.traverse((obj) => {
      const m = obj as Mesh;
      m.geometry?.dispose?.();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      mats.forEach((mt) => {
        Object.values(mt).forEach((v) => (v as { isTexture?: boolean; dispose?: () => void })?.isTexture && (v as { dispose: () => void }).dispose());
        mt.dispose();
      });
    });
    renderer.dispose();
  };

  return {
    setActive,
    resize,
    setPointer: (x, y) => {
      pointer.x = x;
      pointer.y = y;
      requestRender();
    },
    setScroll: (v) => {
      scroll = v;
      requestRender();
    },
    setHover: (i) => {
      hover = i;
      requestRender();
    },
    bump: (i) => {
      bumpAt[i] = performance.now();
      requestRender();
    },
    setGlyphs,
    dispose,
  };
}
