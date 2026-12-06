"use client";

import { useEffect, useRef } from "react";
import { createSeaScene, type SeaSceneHandle } from "./seaScene";

/** ตัวห่อ React บาง ๆ: ฉากจริงอยู่ใน seaScene.ts (three.js ล้วน ไม่ใช้ React Three Fiber) */
export default function SeaScene({ active, onReady }: { active: boolean; onReady?: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<SeaSceneHandle | null>(null);
  const ready = useRef(onReady);
  ready.current = onReady;

  useEffect(() => {
    if (!host.current) return;
    // โหลดแบบ ssr:false เท่านั้น จึงอ่าน window ได้
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    handle.current = createSeaScene(host.current, { reduced, onReady: () => ready.current?.() });
    return () => {
      handle.current?.dispose();
      handle.current = null;
    };
  }, []);

  useEffect(() => {
    handle.current?.setActive(active);
  }, [active]);

  return <div ref={host} style={{ position: "absolute", inset: 0 }} />;
}
