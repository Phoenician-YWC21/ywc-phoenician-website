"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { LuArrowRight } from "react-icons/lu";
import { PHOENICIAN_LETTERS } from "../../../data/phoenician-letters";
import { triggerHeroLetter } from "./letterVoice";

// three.js โหลดเฉพาะฝั่ง client และหลังหน้าแสดงแล้ว (ไม่ถ่วง first paint)
const SeaScene = dynamic(() => import("./SeaScene"), { ssr: false });

/** เครื่องที่ไม่ควรโหลด 3D: ไม่มี WebGL, เปิดประหยัดเน็ต, เน็ตช้า หรือ RAM/CPU น้อย -> ใช้รูปนิ่งแทน */
function canRun3D() {
  try {
    const nav = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };
    if (nav.connection?.saveData) return false;
    if (nav.connection?.effectiveType && /(^|-)2g$/.test(nav.connection.effectiveType)) return false;
    if (typeof nav.deviceMemory === "number" && nav.deviceMemory < 2) return false;
    if (typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency < 2) return false;
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

const MARQUEE_TEXT = "𐤀   SEA CONNECTS US   𐤌   LETTERS LIVE ON   𐤁   THE PHOENICIAN STORY   ";

/** Hero ใหม่: ฉาก 3D ทะเลยามเย็น + เรือ + ตัวอักษร 22 ตัวลอยวน (กดเพื่อไปดูตัวอักษรนั้น) */
export function Hero3D() {
  const ref = useRef<HTMLElement>(null);
  const [active, setActive] = useState(true);
  const [picked, setPicked] = useState<{ i: number; key: number } | null>(null);
  const [lastIndex, setLastIndex] = useState(0);
  const [speaking, setSpeaking] = useState(false);

  // ตัวอักษรที่เพิ่งกดในฉาก 3D หรือปุ่มสุ่ม: ขึ้นชื่อ + ความหมายสั้น ๆ แล้วจางหายเอง
  useEffect(() => {
    let cardTimer: ReturnType<typeof setTimeout>;
    let speakTimer: ReturnType<typeof setTimeout>;
    const on = (e: Event) => {
      const i = (e as CustomEvent<{ index: number }>).detail?.index;
      if (typeof i !== "number") return;
      setLastIndex(i);
      setPicked({ i, key: Date.now() });
      setSpeaking(true);
      clearTimeout(cardTimer);
      clearTimeout(speakTimer);
      cardTimer = setTimeout(() => setPicked(null), 4000);
      speakTimer = setTimeout(() => setSpeaking(false), 1800);
    };
    window.addEventListener("pho:hero-letter", on);
    return () => {
      window.removeEventListener("pho:hero-letter", on);
      clearTimeout(cardTimer);
      clearTimeout(speakTimer);
    };
  }, []);

  // three.js (~250 KB gzip) โหลดหลังหน้าเว็บพร้อมแล้ว ตอนเครื่องว่าง และเฉพาะเครื่องที่รับไหว
  // ระหว่างนั้นโชว์รูปนิ่งของฉาก (hero-poster) แล้วเฟดเข้า 3D เมื่อพร้อม
  const [load3d, setLoad3d] = useState(false);
  const [ready3d, setReady3d] = useState(false);
  useEffect(() => {
    if (!canRun3D()) return;
    let idle = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const go = () => {
      const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      if (ric) idle = ric(() => setLoad3d(true), { timeout: 2500 });
      else timer = setTimeout(() => setLoad3d(true), 600);
    };
    if (document.readyState === "complete") go();
    else window.addEventListener("load", go, { once: true });
    return () => {
      window.removeEventListener("load", go);
      if (timer) clearTimeout(timer);
      const cic = (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
      if (idle && cic) cic(idle);
    };
  }, []);

  const letter = picked ? PHOENICIAN_LETTERS[picked.i] : null;
  const samplerLetter = PHOENICIAN_LETTERS[lastIndex] ?? PHOENICIAN_LETTERS[0];

  const handleSampleLetter = () => {
    const total = PHOENICIAN_LETTERS.length;
    const offset = 1 + Math.floor(Math.random() * (total - 1));
    const nextIndex = (lastIndex + offset) % total;
    triggerHeroLetter(nextIndex, "sampler");
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <>
      <section className="hero3d" id="home" ref={ref}>
        <div className="hero3d-stage">
          <picture>
            <source media="(max-width: 800px)" srcSet="/img/hero-poster-800.webp" />
            <img className="hero3d-poster" src="/img/hero-poster.webp" alt="" aria-hidden="true" fetchPriority="high" decoding="async" />
          </picture>
          {load3d && (
            <div className={`hero3d-canvas${ready3d ? " is-ready" : ""}`}>
              <SeaScene active={active} onReady={() => setReady3d(true)} />
            </div>
          )}
        </div>
        <div className="hero3d-content">
          <h1 className="hero3d-title">
            อักษร <em>22</em> ตัว
            <br />
            <span>ที่แล่นข้ามกาลเวลา</span>
          </h1>

          <p className="hero3d-thai">
            จากท่าเรือไทร์สู่ชายฝั่งเมดิเตอร์เรเนียน ชาว<strong>ฟินิเชียน</strong>
            ไม่ได้บรรทุกแค่สีย้อมม่วงและไม้ซีดาร์ แต่พกพยัญชนะ 22 ตัวออกทะเล
            จนแตกสายเป็นกรีก ละติน และอักษรไทยที่เราใช้วันนี้
          </p>

          <div className="hero3d-actions">
            <a className="hero3d-cta" href="#civilization">
              <span>เริ่มออกเดินทาง</span>
              <span className="hero3d-cta-orb" aria-hidden="true">
                <LuArrowRight size={17} strokeWidth={2.2} />
              </span>
            </a>

            <button
              type="button"
              className={`hero3d-sampler${speaking ? " is-speaking" : ""}`}
              onClick={handleSampleLetter}
            >
              <span className="hero3d-sampler-glyph glyph" aria-hidden="true">
                {samplerLetter.glyph}
              </span>
              <span className="hero3d-sampler-text">
                {picked
                  ? `${samplerLetter.thai} (${samplerLetter.name}) · ฟังตัวอื่น`
                  : "สุ่มฟังเสียงอักษร 22 ตัว"}
              </span>
              <span className="hero3d-sampler-wave" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </button>
          </div>

          <p className="hero3d-hint">
            หรือแตะตัวอักษรที่ลอยรอบเรือในฉาก 3 มิติเพื่อฟังเสียงชื่อจริง
          </p>
        </div>

        <div className="hero3d-picked" aria-live="polite">
          {letter && (
            <div key={picked!.key} className="hero3d-card">
              <span className="hero3d-card-orb glyph" aria-hidden="true">
                {letter.glyph}
              </span>
              <div>
                <b>{letter.thai}</b> <small>{letter.name}</small>
                <p>{letter.sound}</p>
              </div>
            </div>
          )}
        </div>
        <div className="hero3d-scroll" aria-hidden="true">
          <span className="scroll-mouse" /> เลื่อนลง
        </div>
      </section>
      <div className="marquee" aria-hidden="true">
        <div>
          {MARQUEE_TEXT}
          {MARQUEE_TEXT}
        </div>
      </div>
    </>
  );
}
