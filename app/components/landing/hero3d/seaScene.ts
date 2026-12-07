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
  Raycaster,
  RepeatWrapping,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from "three";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import { Water } from "three/examples/jsm/objects/Water.js";
import { buildShip } from "./ship";
import { triggerHeroLetter } from "./letterVoice";
import { PHOENICIAN_LETTERS } from "../../../data/phoenician-letters";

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

/** วาดตัวอักษรลง canvas → texture (ใช้ฟอนต์ฟินิเชียนของเว็บ) */
function glyphTexture(glyph: string, family: string) {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(255,214,140,0.55)");
  grad.addColorStop(0.45, "rgba(255,170,90,0.12)");
  grad.addColorStop(1, "rgba(255,170,90,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  ctx.font = `150px ${family}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(255,200,120,0.9)";
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#fff1cf";
  ctx.fillText(glyph, size / 2, size / 2 + 6);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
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

export type SeaSceneHandle = { setActive: (on: boolean) => void; dispose: () => void };

export function createSeaScene(host: HTMLElement, opts: { reduced: boolean; onReady?: () => void }): SeaSceneHandle {
  const { reduced } = opts;
  // สถานะ loop ประกาศก่อนทุกอย่าง เพราะ requestRender ถูกเรียกตั้งแต่ resize ครั้งแรก
  let looping = false;
  let pending = 0;
  let disposed = false;
  let started = false; // true หลังคอมไพล์ shader เสร็จและวาดภาพแรกแล้ว
  let activeWanted = true;
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.4;
  renderer.outputColorSpace = SRGBColorSpace;
  // จอเล็ก (มือถือ) จำกัด dpr 1.25: วาดพิกเซลน้อยลงราวครึ่ง ตาแทบแยกไม่ออกบนฉากทะเลที่นุ่มอยู่แล้ว
  const maxDpr = Math.min(window.innerWidth, window.innerHeight) < 600 ? 1.25 : 1.75;
  renderer.setPixelRatio(Math.min(Math.max(1, window.devicePixelRatio || 1), maxDpr));
  const canvas = renderer.domElement;
  canvas.className = "sea-canvas";
  canvas.setAttribute("aria-hidden", "true");
  host.appendChild(canvas);

  const scene = new Scene();
  scene.fog = new Fog("#7a3a48", 25, 140);
  const camera = new PerspectiveCamera(45, 1, 0.1, 1000);
  camera.position.set(0, 1.7, 7.5);
  camera.lookAt(0, 0, 0);

  // ดวงอาทิตย์ต่ำเหนือขอบฟ้าด้านหลังฉาก (elevation ~3°)
  const sun = new Vector3().setFromSphericalCoords(1, MathUtils.degToRad(88.6), MathUtils.degToRad(178));
  scene.add(new HemisphereLight("#ffc98f", "#2a1630", 0.55));
  const sunLight = new DirectionalLight("#ffb877", 2.2);
  sunLight.position.set(sun.x * 40, sun.y * 40 + 6, sun.z * 40);
  scene.add(sunLight);
  const fill = new DirectionalLight("#ffe2c4", 1.3);
  fill.position.set(3, 5, 10);
  scene.add(fill);

  // ท้องฟ้ายามเย็น (Sky: แสงกระเจิงในบรรยากาศ)
  const sky = new Sky();
  sky.scale.setScalar(450);
  const su = sky.material.uniforms;
  su.turbidity.value = 10;
  su.rayleigh.value = 3.4;
  su.mieCoefficient.value = 0.006;
  su.mieDirectionalG.value = 0.86;
  su.sunPosition.value.copy(sun);
  scene.add(sky);

  // ทะเล: Water สะท้อนท้องฟ้า/เรือจริง + ระลอกคลื่นจาก normal map
  const normals = new TextureLoader().load("/textures/waternormals-512.webp", (t) => {
    t.wrapS = t.wrapT = RepeatWrapping;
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

  // จอกว้าง: เลื่อนเรือ+ตัวอักษรไปทางขวา ไม่ให้ทับข้อความ hero ด้านซ้าย · จอแคบ: ถอยลงไปด้านล่าง
  const stage = new Group();
  scene.add(stage);
  const shipWrap = new Group();
  shipWrap.position.set(0, -0.38, -1.8);
  shipWrap.rotation.y = -1.15;
  shipWrap.scale.setScalar(0.78);
  const ship = buildShip();
  shipWrap.add(ship.root);
  stage.add(shipWrap);

  // ตัวอักษร 22 ตัว (สร้างเมื่อฟอนต์ฟินิเชียนโหลดเสร็จ)
  const glyphGroup = new Group();
  stage.add(glyphGroup);
  const sprites: Sprite[] = [];
  const bump: number[] = [];
  let hover = -1;
  const n = PHOENICIAN_LETTERS.length;
  const fam = getComputedStyle(document.documentElement).getPropertyValue("--font-pho-glyph").trim() || "serif";
  const addGlyphs = () => {
    if (disposed) return;
    PHOENICIAN_LETTERS.forEach((l, i) => {
      const s = new Sprite(new SpriteMaterial({ map: glyphTexture(l.glyph, fam), transparent: true, depthWrite: false, toneMapped: false }));
      s.scale.set(0.72, 0.72, 1);
      s.userData.index = i;
      sprites.push(s);
      glyphGroup.add(s);
    });
    requestRender();
  };
  document.fonts.load(`150px ${fam}`, PHOENICIAN_LETTERS[0].glyph).then(addGlyphs, addGlyphs);

  const onLetter = (e: Event) => {
    const d = (e as CustomEvent<{ index: number }>).detail;
    if (typeof d?.index === "number") bump[d.index] = performance.now();
    requestRender();
  };
  window.addEventListener("pho:hero-letter", onLetter);

  // pointer (-1..1) เทียบกับกรอบ hero แบบเดียวกับ R3F
  const pointer = new Vector2();
  const raycaster = new Raycaster();
  const rectOf = () => host.getBoundingClientRect();
  const setPointer = (e: PointerEvent | MouseEvent) => {
    const r = rectOf();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  };
  const pickAt = (): number => {
    if (!sprites.length) return -1;
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(sprites as Object3D[], false)[0];
    return hit ? (hit.object.userData.index as number) : -1;
  };
  const onMove = (e: PointerEvent) => {
    setPointer(e);
    const i = pickAt();
    if (i !== hover) {
      hover = i;
      document.body.style.cursor = i >= 0 ? "pointer" : "";
    }
    requestRender();
  };
  const onLeave = () => {
    if (hover !== -1) document.body.style.cursor = "";
    hover = -1;
  };
  const onClick = (e: MouseEvent) => {
    if ((e.target as Element | null)?.closest?.("a,button")) return;
    setPointer(e);
    const i = pickAt();
    if (i >= 0) triggerHeroLetter(i, "scene");
  };
  // ฟัง event ที่ parent ของ canvas (ข้อความ hero อยู่ด้านบนแต่ pointer-events:none ยกเว้นปุ่ม)
  const evHost = host.closest(".hero3d") ?? host;
  evHost.addEventListener("pointermove", onMove as EventListener);
  evHost.addEventListener("pointerleave", onLeave);
  evHost.addEventListener("click", onClick as EventListener);

  // ขนาด
  let width = 1;
  let height = 1;
  const resize = () => {
    width = Math.max(1, host.clientWidth);
    height = Math.max(1, host.clientHeight);
    renderer.setSize(width, height, false);
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    requestRender();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  // เวลา (แบบ clock.elapsedTime ของ R3F)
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
      // เด้งตอนกด: ขยายแล้วหดกลับใน ~0.6 วินาที
      const since = (now - (bump[i] ?? -1e9)) / 600;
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

    // กล้องเอียงตามเมาส์ และลอยขึ้นเมื่อเลื่อนหน้า
    const scroll = Math.min(1, window.scrollY / Math.max(1, window.innerHeight));
    const tx = reduced ? 0 : pointer.x * 0.9;
    const ty = 1.7 + (reduced ? 0 : pointer.y * 0.35) + scroll * 2.2;
    camera.position.x += (tx - camera.position.x) * 0.05;
    camera.position.y += (ty - camera.position.y) * 0.05;
    camera.lookAt(0, 0.9 + scroll * 0.6, -4);

    renderer.render(scene, camera);
  };

  // วาดต่อเนื่องเมื่อ active และไม่ลดการเคลื่อนไหว · นอกนั้นวาดเมื่อมีการเปลี่ยนแปลง
  function requestRender() {
    if (looping || pending || disposed || !started) return;
    pending = requestAnimationFrame(() => {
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

  // คอมไพล์ shader แบบขนาน (KHR_parallel_shader_compile) ก่อนวาดภาพแรก
  // ไม่งั้นเฟรมแรกต้องคอมไพล์ water/sky/วัสดุทั้งหมดบน main thread ค้างหน้าเว็บเกือบวินาทีบนมือถือ
  // ระหว่างนี้รูปนิ่ง (poster) ยังแสดงอยู่ จึงไม่มีจอว่าง
  const firstFrame = () => {
    if (started || disposed) return;
    started = true;
    requestAnimationFrame(() => {
      frame();
      requestAnimationFrame(() => opts.onReady?.());
      setActive(activeWanted);
    });
  };
  renderer.compileAsync(scene, camera).then(firstFrame, firstFrame);

  const dispose = () => {
    disposed = true;
    renderer.setAnimationLoop(null);
    if (pending) cancelAnimationFrame(pending);
    ro.disconnect();
    window.removeEventListener("pho:hero-letter", onLetter);
    evHost.removeEventListener("pointermove", onMove as EventListener);
    evHost.removeEventListener("pointerleave", onLeave);
    evHost.removeEventListener("click", onClick as EventListener);
    document.body.style.cursor = "";
    scene.traverse((o) => {
      const m = o as Mesh;
      m.geometry?.dispose?.();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      mats.forEach((mt) => {
        Object.values(mt).forEach((v) => (v as { isTexture?: boolean; dispose?: () => void })?.isTexture && (v as { dispose: () => void }).dispose());
        mt.dispose();
      });
    });
    renderer.dispose();
    canvas.remove();
  };

  return { setActive, dispose };
}
