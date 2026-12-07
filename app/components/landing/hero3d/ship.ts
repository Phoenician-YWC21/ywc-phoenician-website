import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  SRGBColorSpace,
  TubeGeometry,
  Vector2,
  Vector3,
  type Material,
} from "three";
import { makeCanvas } from "./canvas2d";

/**
 * เรือสินค้าฟินิเชียนแบบ "hippos" (สร้างจาก geometry ล้วน ไม่ใช้ไฟล์โมเดล)
 * อ้างอิงลักษณะจากภาพสลักอัสซีเรีย (Khorsabad) และงานโบราณคดีทางทะเล:
 * - ลำเรือกว้าง ป้อม (ยาว:กว้าง ราว 3:1 แบบเรือสินค้า) ต่อไม้กระดานเป็นแนวยาว
 * - หัวเรือ (stem) ตั้งสูง ปลายเป็นหัวม้า · ท้ายเรือ (stern) โค้งงอนม้วนเข้าหาลำเรือ
 * - เสากระโดงเดียว ใบเรือสี่เหลี่ยมบนคานขวาง มีเชือกรั้งใบ (brails) แนวตั้ง
 * - พายสองข้างช่วยบังคับ · บรรทุกโถแอมโฟรา · ตาที่หัวเรือ
 * แถบสีม่วงไทเรียนบนใบเรือ = สีย้อมขึ้นชื่อของฟินิเชียน
 *
 * เขียนด้วย three.js ล้วน (ไม่ใช้ React Three Fiber) เพื่อให้ bundle import เฉพาะคลาสที่ใช้
 */

export const SHIP_LENGTH = 4.4;
const L = SHIP_LENGTH / 2; // ครึ่งความยาว
const BEAM = 0.75; // ครึ่งความกว้างที่กลางลำ
const DEPTH = 0.55;

type V3 = [number, number, number];

/** ลำเรือ: loft หน้าตัดรูปตัว U ไปตามความยาว ขอบบน (sheer) ยกขึ้นที่หัวและท้าย */
function hullGeometry() {
  const nu = 48;
  const nv = 18;
  const pos: number[] = [];
  const uv: number[] = [];
  for (let i = 0; i <= nu; i++) {
    const u = (i / nu) * 2 - 1; // -1 ท้าย, 1 หัว
    const taper = Math.pow(Math.max(0, 1 - u * u), 0.55);
    const w = BEAM * taper + 0.015;
    const d = DEPTH * (0.35 + 0.65 * Math.pow(Math.max(0, 1 - u * u), 0.35));
    const sheer = 0.32 * Math.pow(Math.abs(u), 2.4);
    for (let j = 0; j <= nv; j++) {
      const a = (j / nv) * Math.PI; // 0 = ขอบซ้าย, PI = ขอบขวา
      const x = u * L;
      const z = -Math.cos(a) * w;
      const y = sheer - Math.sin(a) * d * (1 - 0.15 * Math.cos(a) ** 2);
      pos.push(x, y, z);
      uv.push(i / nu, j / nv);
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j;
      const b = a + nv + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** ลายไม้กระดานต่อกันเป็นแนวยาว (canvas texture) */
function plankTexture() {
  const c = makeCanvas(512, 256);
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  ctx.fillStyle = "#6e4127";
  ctx.fillRect(0, 0, 512, 256);
  const rows = 9;
  for (let r = 0; r < rows; r++) {
    const y = (r / rows) * 256;
    ctx.fillStyle = r % 2 ? "#74462b" : "#683c23";
    ctx.fillRect(0, y, 512, 256 / rows);
    ctx.fillStyle = "rgba(30,15,8,0.55)";
    ctx.fillRect(0, y, 512, 2);
    for (let k = 0; k < 40; k++) {
      ctx.fillStyle = `rgba(${Math.random() > 0.5 ? "255,220,170" : "40,20,10"},${0.04 + Math.random() * 0.05})`;
      ctx.fillRect(Math.random() * 512, y + Math.random() * (256 / rows), 30 + Math.random() * 90, 1);
    }
    // รอยต่อหัวไม้
    const off = (r * 137) % 512;
    ctx.fillStyle = "rgba(30,15,8,0.5)";
    ctx.fillRect(off, y, 2, 256 / rows);
  }
  // แถบม่วงไทเรียนใต้ขอบเรือ
  ctx.fillStyle = "#6d1349";
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillRect(0, 246, 512, 10);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.repeat.set(2, 1);
  return t;
}

/** ใบเรือผ้าลินินพร้อมแถบม่วงแนวนอน และเชือก brails แนวตั้ง */
function sailTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  ctx.fillStyle = "#efe0bf";
  ctx.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 900; k++) {
    ctx.fillStyle = `rgba(120,90,50,${Math.random() * 0.06})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // ตะเข็บผืนผ้า
  ctx.fillStyle = "rgba(140,105,60,0.35)";
  for (let y = 32; y < 256; y += 32) ctx.fillRect(0, y, 256, 2);
  // แถบม่วงไทเรียน
  ctx.fillStyle = "#6d1349";
  ctx.fillRect(0, 96, 256, 26);
  ctx.fillStyle = "#8e1c4f";
  ctx.fillRect(0, 134, 256, 10);
  // brails
  ctx.fillStyle = "rgba(70,45,25,0.75)";
  for (let x = 24; x < 256; x += 30) ctx.fillRect(x, 0, 2, 256);
  // อักษร Aleph กลางใบ (ลายเส้น)
  ctx.strokeStyle = "rgba(109,19,73,0.85)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(98, 196);
  ctx.lineTo(158, 160);
  ctx.moveTo(110, 150);
  ctx.lineTo(150, 214);
  ctx.moveTo(122, 176);
  ctx.lineTo(96, 214);
  ctx.stroke();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function sailGeometry() {
  const g = new PlaneGeometry(2.5, 1.75, 20, 14);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / 1.25;
    const y = p.getY(i) / 0.875;
    // โป่งรับลม: กลางผืนออกมามากสุด ขอบล่างย้วยกว่าขอบบน (ผูกติดคาน)
    p.setZ(i, 0.42 * (1 - x * x) * (0.55 + 0.45 * (1 - y) / 2) * (1 - 0.25 * y * y));
  }
  g.computeVertexNormals();
  return g;
}

/** เส้นท่อตามโค้ง (เสาหัว/ท้ายเรือ) */
function tube(points: V3[], r: number, seg = 40) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  return new TubeGeometry(curve, seg, r, 10, false);
}

const std = (o: ConstructorParameters<typeof MeshStandardMaterial>[0]) => new MeshStandardMaterial(o);

function mesh(geo: BufferGeometry, mat: Material, pos?: V3, rot?: V3) {
  const m = new Mesh(geo, mat);
  if (pos) m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  return m;
}

/** เชือก: กระบอกบาง ๆ ระหว่างจุดสองจุด */
function rope(a: V3, b: V3, mat: Material, r = 0.008) {
  const va = new Vector3(...a);
  const vb = new Vector3(...b);
  const dir = vb.clone().sub(va);
  const m = new Mesh(new CylinderGeometry(r, r, dir.length(), 5), mat);
  m.position.copy(va.add(vb).multiplyScalar(0.5));
  m.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize()));
  return m;
}

const OARS = 5;
const STEM_TOP: V3 = [L + 0.55, 1.55, 0];

/** สร้างเรือทั้งลำ คืน group + ฟังก์ชันขยับพายตามเวลา */
export function buildShip() {
  const root = new Group();
  const wood = std({ color: "#5a3420", roughness: 0.8 });
  const ropeMat = std({ color: "#3a2a1c", roughness: 1 });
  const brass = std({ color: "#b98a3e", metalness: 0.35, roughness: 0.45 });
  const mast = std({ color: "#3b2416" });
  const oarMat = std({ color: "#7a5232" });

  // ลำเรือ ดาดฟ้า ขอบเรือ
  root.add(mesh(hullGeometry(), std({ map: plankTexture(), side: DoubleSide, roughness: 0.8 })));
  root.add(mesh(new PlaneGeometry(SHIP_LENGTH * 0.78, BEAM * 1.55), std({ color: "#8a5a36", roughness: 0.9 }), [0, -0.06, 0], [-Math.PI / 2, 0, 0]));
  const gunwaleMat = std({ color: "#4a2a18", roughness: 0.8 });
  for (const s of [1, -1]) {
    const pts: V3[] = [];
    for (let i = 0; i <= 24; i++) {
      const u = (i / 24) * 1.9 - 0.95;
      const w = BEAM * Math.pow(Math.max(0, 1 - u * u), 0.55) + 0.02;
      pts.push([u * L, 0.32 * Math.pow(Math.abs(u), 2.4) + 0.02, s * w]);
    }
    root.add(mesh(tube(pts, 0.03, 60), gunwaleMat));
  }

  // หัวเรือ + หัวม้า (hippos)
  root.add(mesh(tube([[L - 0.25, -0.15, 0], [L + 0.05, 0.25, 0], [L + 0.3, 0.75, 0], [L + 0.45, 1.2, 0], STEM_TOP], 0.075), wood));
  const head = new Group();
  head.position.set(...STEM_TOP);
  head.rotation.z = -0.25;
  head.add(mesh(new CapsuleGeometry(0.085, 0.26, 6, 10), brass, [0.14, 0.05, 0], [0, 0, -1.05]));
  for (const z of [0.04, -0.04]) head.add(mesh(new ConeGeometry(0.03, 0.11, 6), brass, [0, 0.2, z], [0, 0, 0.3]));
  // แผงคอ
  head.add(mesh(new BoxGeometry(0.05, 0.22, 0.03), std({ color: "#6d1349" }), [-0.05, 0.06, 0], [0, 0, 0.4]));
  root.add(head);
  // ตาที่หัวเรือ
  const eyeMat = new MeshBasicMaterial({ color: "#f2e6cc", side: DoubleSide });
  for (const s of [1, -1]) root.add(mesh(new CircleGeometry(0.07, 16), eyeMat, [L - 0.18, 0.12, s * 0.2], [0, s * 0.55, 0]));

  // ท้ายเรือโค้งงอนขึ้นแล้วม้วนกลับเข้าหาลำเรือ (ทรงหางปลา)
  root.add(
    mesh(
      tube([[-L + 0.25, -0.15, 0], [-L - 0.05, 0.3, 0], [-L - 0.3, 0.85, 0], [-L - 0.3, 1.3, 0], [-L - 0.05, 1.45, 0], [-L + 0.12, 1.3, 0], [-L + 0.05, 1.15, 0]], 0.07, 60),
      wood,
    ),
  );
  // พายบังคับท้ายเรือ
  for (const s of [1, -1]) root.add(mesh(new BoxGeometry(1.2, 0.03, 0.12), wood, [-L + 0.35, -0.05, s * 0.55], [s * 0.35, 0, -0.9]));

  // เสากระโดง คาน ใบเรือ
  root.add(mesh(new CylinderGeometry(0.045, 0.06, 2.9, 10), mast, [0.15, 1.35, 0]));
  root.add(mesh(new CylinderGeometry(0.03, 0.03, 2.8, 8), mast, [0.15, 2.45, 0], [Math.PI / 2, 0, 0]));
  root.add(mesh(sailGeometry(), std({ map: sailTexture(), side: DoubleSide, roughness: 0.95 }), [0.22, 1.56, 0], [0, -Math.PI / 2, 0]));
  root.add(rope([0.15, 2.75, 0], STEM_TOP, ropeMat));
  root.add(rope([0.15, 2.75, 0], [-L - 0.15, 1.2, 0], ropeMat));
  root.add(rope([0.15, 2.45, 1.38], [-0.9, 0.1, 0.62], ropeMat));
  root.add(rope([0.15, 2.45, -1.38], [-0.9, 0.1, -0.62], ropeMat));

  // สินค้า: โถแอมโฟรา
  const amphora = new LatheGeometry(
    [[0.0, -0.2], [0.035, -0.19], [0.09, -0.08], [0.105, 0.03], [0.08, 0.11], [0.04, 0.15], [0.035, 0.2], [0.045, 0.21]].map(([x, y]) => new Vector2(x, y)),
    14,
  );
  const clay = std({ color: "#b4663c", roughness: 0.85 });
  for (const [p, tilt] of [[[1.05, 0.15, 0.22], 0.15], [[1.05, 0.15, -0.2], -0.1], [[1.35, 0.15, 0.02], 0], [[-0.85, 0.15, 0.15], 0.1], [[-0.85, 0.15, -0.18], 0]] as [V3, number][])
    root.add(mesh(amphora, clay, p, [0, 0, tilt]));

  // พาย 2 ข้าง (จังหวะพายพร้อมกัน)
  const oars: { g: Group; side: number; k: number }[] = [];
  const oarShaft = new CylinderGeometry(0.014, 0.014, 1.4, 5);
  const oarBlade = new BoxGeometry(0.03, 0.02, 0.3);
  for (const s of [1, -1])
    for (let k = 0; k < OARS; k++) {
      const x = -0.6 + k * 0.42;
      const u = x / L;
      const w = BEAM * Math.pow(Math.max(0, 1 - u * u), 0.55);
      const g = new Group();
      g.position.set(x, 0.06, s * w);
      g.add(mesh(oarShaft, oarMat, [0, 0, s * 0.7], [Math.PI / 2, 0, 0]));
      g.add(mesh(oarBlade, oarMat, [0, 0, s * 1.35]));
      root.add(g);
      oars.push({ g, side: s, k });
    }

  const update = (t: number) => {
    for (const o of oars) {
      const ph = t * 1.6 + o.k * 0.15;
      o.g.rotation.y = o.side * Math.sin(ph) * 0.35;
      o.g.rotation.x = o.side * (0.55 + Math.cos(ph) * 0.12);
    }
  };
  return { root, update };
}
