"use client";

import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import { Water } from "three/examples/jsm/objects/Water.js";
import { PhoenicianShip } from "./PhoenicianShip";
import { triggerHeroLetter } from "./letterVoice";
import { PHOENICIAN_LETTERS } from "../../../data/phoenician-letters";

/**
 * Hero 3D: ท้องฟ้า (Sky) + ทะเลสะท้อนแสง (Water) + เกาะไทร์ + เรือฟินิเชียน (hippos) + ตัวอักษร 22 ตัวลอยวน
 * - กดตัวอักษร = อ่านชื่อทันที (public/audio/letters) + ส่ง event "pho:hero-letter" ให้ Hero3D ขึ้นชื่อ
 * - เมาส์/นิ้วขยับ = มุมกล้องเอียงตาม · เลื่อนหน้าลง = กล้องลอยขึ้น
 * - หยุดวาดเมื่อ hero พ้นจอ (prop active) · ผู้ใช้ตั้งลดการเคลื่อนไหว = วาดภาพนิ่ง
 */

/** ท้องฟ้ายามเย็น (Sky ของ three.js: แสงกระเจิงในบรรยากาศ) */
function SunsetSky({ sun }: { sun: THREE.Vector3 }) {
  const sky = useMemo(() => {
    const s = new Sky();
    s.scale.setScalar(450);
    const u = s.material.uniforms;
    u.turbidity.value = 10;
    u.rayleigh.value = 3.4;
    u.mieCoefficient.value = 0.006;
    u.mieDirectionalG.value = 0.86;
    u.sunPosition.value.copy(sun);
    return s;
  }, [sun]);
  return <primitive object={sky} />;
}

/** ทะเล: Water ของ three.js สะท้อนท้องฟ้า/เรือจริง + ระลอกคลื่นจาก normal map */
function Ocean({ sun, reduced }: { sun: THREE.Vector3; reduced: boolean }) {
  const water = useMemo(() => {
    const normals = new THREE.TextureLoader().load("/textures/waternormals-512.webp", (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
    });
    const w = new Water(new THREE.PlaneGeometry(600, 600), {
      textureWidth: 512,
      textureHeight: 512,
      waterNormals: normals,
      sunDirection: sun.clone().normalize(),
      sunColor: 0xffd29a,
      waterColor: 0x1d1a2c,
      distortionScale: 2.6,
      fog: true,
    });
    w.rotation.x = -Math.PI / 2;
    w.position.y = -0.45;
    return w;
  }, [sun]);
  const ref = useRef<Water>(null);
  useFrame((_, dt) => {
    if (ref.current && !reduced) ref.current.material.uniforms.time.value += dt * 0.45;
  });
  return <primitive ref={ref} object={water} />;
}

/** เกาะเมืองไทร์ (Tyre) และชายฝั่งที่ขอบฟ้า: เงามืดทาบแสงอาทิตย์ */
function Coast() {
  const mat = <meshStandardMaterial color="#2a1626" roughness={1} />;
  const towers = useMemo(
    () => Array.from({ length: 14 }, (_, i) => ({ x: -9 + i * 1.1 + Math.sin(i * 7) * 0.3, h: 0.6 + ((i * 37) % 10) / 9, w: 0.45 + ((i * 13) % 5) / 12 })),
    [],
  );
  return (
    <group position={[-26, -0.45, -115]} scale={0.8}>
      {/* เกาะ */}
      <mesh position={[-3, 0, 0]} scale={[11, 0.9, 3]}>
        <sphereGeometry args={[1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        {mat}
      </mesh>
      {/* กำแพงเมืองและหอคอย */}
      {towers.map((t, i) => (
        <mesh key={i} position={[t.x, 0.9 + t.h / 2, 0]}>
          <boxGeometry args={[t.w, t.h, 1.2]} />
          {mat}
        </mesh>
      ))}
      <mesh position={[-3, 1.1, 0.2]}>
        <boxGeometry args={[16, 0.5, 1]} />
        {mat}
      </mesh>
      {/* ภูเขาเลบานอนไกลออกไป */}
      <mesh position={[60, 0, -40]} scale={[55, 4.5, 12]}>
        <sphereGeometry args={[1, 32, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#3d1d33" roughness={1} />
      </mesh>
    </group>
  );
}

/** ละอองแสงสีทองลอยเหนือน้ำ */
function Motes({ reduced }: { reduced: boolean }) {
  const pts = useRef<THREE.Points>(null);
  const geo = useMemo(() => {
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
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(a, 3));
    return g;
  }, []);
  useFrame(({ clock }) => {
    if (pts.current && !reduced) pts.current.rotation.y = Math.sin(clock.elapsedTime * 0.05) * 0.2;
  });
  return (
    <points ref={pts} geometry={geo}>
      <pointsMaterial color="#ffd59a" size={0.05} transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

/** คลื่นสำหรับให้เรือโคลง (Water ไม่ขยับ vertex จึงใช้สูตรนี้แยก) */
function swell(t: number) {
  return { y: 0.06 * Math.sin(t * 0.9) + 0.03 * Math.sin(t * 1.7), roll: 0.045 * Math.sin(t * 0.8), pitch: 0.03 * Math.sin(t * 0.6 + 1) };
}

function Ship({ reduced }: { reduced: boolean }) {
  const ship = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = ship.current;
    if (!g) return;
    const s = swell(reduced ? 0 : clock.elapsedTime);
    g.position.y = -0.38 + s.y;
    g.rotation.x = s.roll;
    g.rotation.z = s.pitch;
  });
  return (
    <group ref={ship} position={[0, -0.38, -1.8]} rotation-y={-1.15} scale={0.78}>
      <PhoenicianShip />
    </group>
  );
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
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function Glyphs({ family, reduced }: { family: string; reduced: boolean }) {
  const group = useRef<THREE.Group>(null);
  const [hover, setHover] = useState(-1);
  const textures = useMemo(() => PHOENICIAN_LETTERS.map((l) => glyphTexture(l.glyph, family)), [family]);
  useEffect(() => () => textures.forEach((t) => t.dispose()), [textures]);
  const sprites = useRef<(THREE.Sprite | null)[]>([]);
  const n = PHOENICIAN_LETTERS.length;

  useFrame(({ clock }) => {
    const t = reduced ? 0 : clock.elapsedTime;
    if (group.current) group.current.rotation.y = t * 0.06;
    sprites.current.forEach((s, i) => {
      if (!s) return;
      const a = (i / n) * Math.PI * 2;
      const r = 4.2 + 0.6 * Math.sin(i * 1.7);
      s.position.set(Math.cos(a) * r, 1.3 + 0.9 * Math.sin(i * 2.3) + 0.25 * Math.sin(t * 0.9 + i), Math.sin(a) * r - 1.5);
      // เด้งตอนกด: ขยายแล้วหดกลับใน ~0.6 วินาที
      const since = (performance.now() - (bump.current[i] ?? -1e9)) / 600;
      const pop = since < 1 ? Math.sin(since * Math.PI) * 0.9 : 0;
      const target = (hover === i ? 1.25 : 0.72) + pop;
      const k = s.scale.x + (target - s.scale.x) * 0.15;
      s.scale.set(k, k, 1);
    });
  });

  // กดตัวอักษร = เล่นเสียงชื่อทันที (ไฟล์ Paxa ที่อัดไว้) + เด้ง + บอก Hero3D ให้ขึ้นชื่อ · ไม่เลื่อนหน้า
  const bump = useRef<number[]>([]);

  useEffect(() => {
    const onLetter = (e: Event) => {
      const detail = (e as CustomEvent<{ index: number }>).detail;
      if (typeof detail?.index === "number") {
        bump.current[detail.index] = performance.now();
      }
    };
    window.addEventListener("pho:hero-letter", onLetter);
    return () => window.removeEventListener("pho:hero-letter", onLetter);
  }, []);

  const pick = (i: number) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    triggerHeroLetter(i, "scene");
  };

  return (
    <group ref={group}>
      {PHOENICIAN_LETTERS.map((l, i) => (
        <sprite
          key={l.name}
          ref={(s) => {
            sprites.current[i] = s;
          }}
          scale={[0.72, 0.72, 1]}
          onClick={pick(i)}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHover(i);
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            setHover(-1);
            document.body.style.cursor = "";
          }}
        >
          <spriteMaterial map={textures[i]} transparent depthWrite={false} toneMapped={false} />
        </sprite>
      ))}
    </group>
  );
}

/** จอกว้าง: เลื่อนเรือ+ตัวอักษรไปทางขวา ไม่ให้ทับข้อความ hero ด้านซ้าย · จอแคบ: ถอยลงไปด้านล่าง */
function Stage({ children }: { children: ReactNode }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ size }) => {
    if (!g.current) return;
    const aspect = size.width / Math.max(1, size.height);
    const x = aspect > 1.2 ? Math.min(3.2, (aspect - 1) * 2.6) : 0;
    const z = aspect > 1.2 ? 0 : -2.5;
    g.current.position.x += (x - g.current.position.x) * 0.2;
    g.current.position.z += (z - g.current.position.z) * 0.2;
  });
  return <group ref={g}>{children}</group>;
}

/** กล้องเอียงตามเมาส์ และลอยขึ้นเมื่อเลื่อนหน้า */
function CameraRig({ reduced }: { reduced: boolean }) {
  // ใช้ camera/pointer จาก state ของ useFrame (three.js object ที่ R3F ให้แก้ทุกเฟรม)
  useFrame(({ camera, pointer }) => {
    const scroll = Math.min(1, window.scrollY / Math.max(1, window.innerHeight));
    const tx = reduced ? 0 : pointer.x * 0.9;
    const ty = 1.7 + (reduced ? 0 : pointer.y * 0.35) + scroll * 2.2;
    camera.position.x += (tx - camera.position.x) * 0.05;
    camera.position.y += (ty - camera.position.y) * 0.05;
    camera.lookAt(0, 0.9 + scroll * 0.6, -4);
  });
  return null;
}

export default function SeaScene({ active, onReady }: { active: boolean; onReady?: () => void }) {
  const [family, setFamily] = useState<string | null>(null);
  // ดวงอาทิตย์ต่ำเหนือขอบฟ้าด้านหลังฉาก (elevation ~3°)
  const sun = useMemo(() => new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(88.6), THREE.MathUtils.degToRad(178)), []);
  // โหลดแบบ ssr:false เท่านั้น จึงอ่าน window ได้ตั้งแต่ตอนสร้าง state
  const [reduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    // ชื่อฟอนต์จริงที่ next/font ตั้งให้ (มี hash) อยู่ในตัวแปร --font-pho-glyph
    const fam = getComputedStyle(document.documentElement).getPropertyValue("--font-pho-glyph").trim() || "serif";
    const done = () => setFamily(fam);
    document.fonts.load(`150px ${fam}`, PHOENICIAN_LETTERS[0].glyph).then(done, done);
  }, []);

  return (
    <Canvas
      className="sea-canvas"
      dpr={[1, 1.75]}
      camera={{ position: [0, 1.7, 7.5], fov: 45, near: 0.1, far: 1000 }}
      frameloop={active && !reduced ? "always" : "demand"}
      gl={{ antialias: true, powerPreference: "high-performance", toneMappingExposure: 0.4 }}
      aria-hidden="true"
      onCreated={() => requestAnimationFrame(() => requestAnimationFrame(() => onReady?.()))}
    >
      <fog attach="fog" args={["#7a3a48", 25, 140]} />
      <hemisphereLight args={["#ffc98f", "#2a1630", 0.55]} />
      <directionalLight position={[sun.x * 40, sun.y * 40 + 6, sun.z * 40]} intensity={2.2} color="#ffb877" />
      <directionalLight position={[3, 5, 10]} intensity={1.3} color="#ffe2c4" />
      <SunsetSky sun={sun} />
      <Ocean sun={sun} reduced={reduced} />
      <Coast />
      <Motes reduced={reduced} />
      <Stage>
        <Ship reduced={reduced} />
        {family && <Glyphs family={family} reduced={reduced} />}
      </Stage>
      <CameraRig reduced={reduced} />
    </Canvas>
  );
}
