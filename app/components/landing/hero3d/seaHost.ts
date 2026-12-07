import type { SeaCore } from "./seaCore";
import { triggerHeroLetter } from "./letterVoice";
import { PHOENICIAN_LETTERS } from "../../../data/phoenician-letters";

export type SeaSceneHandle = { setActive: (on: boolean) => void; dispose: () => void };

/** วาดตัวอักษรลง canvas → texture (ใช้ฟอนต์ฟินิเชียนของเว็บ) */
function glyphCanvas(glyph: string, family: string) {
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
  return c;
}

/**
 * ฝั่งหน้าเว็บของฉาก 3D: จัดการ event, ขนาด, scroll, เสียง, cursor
 * - เบราว์เซอร์ที่ส่ง WebGL canvas ไป worker ได้ (OffscreenCanvas): ฉากทั้งหมดรันใน worker
 * - ที่เหลือ: รัน seaCore บน main thread เหมือนเดิม
 * hit test ตัวอักษรทำที่นี่จากตำแหน่งที่ฉากส่งมา กดแล้วเสียงจึงเล่นได้ทันทีใน event ของผู้ใช้ (Safari ต้องการ)
 */
export function createSeaScene(host: HTMLElement, opts: { reduced: boolean; onReady?: () => void }): SeaSceneHandle {
  const canvas = document.createElement("canvas");
  canvas.className = "sea-canvas";
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.display = "block";
  host.appendChild(canvas);

  const maxDpr = Math.min(window.innerWidth, window.innerHeight) < 600 ? 1.25 : 1.75;
  const dpr = Math.min(Math.max(1, window.devicePixelRatio || 1), maxDpr);
  const init = { width: Math.max(1, host.clientWidth), height: Math.max(1, host.clientHeight), dpr, reduced: opts.reduced, normalsUrl: new URL("/textures/waternormals-512.webp", location.href).href };

  let hits: Float32Array = new Float32Array(0);
  let disposed = false;
  const onReady = () => opts.onReady?.();
  const onHits = (h: Float32Array) => (hits = h);

  type Send = { type: string } & Record<string, unknown>;
  let post: (m: Send, transfer?: Transferable[]) => void;
  let worker: Worker | null = null;
  let inline: SeaCore | null = null;

  const useWorker = typeof Worker !== "undefined" && "transferControlToOffscreen" in canvas && !/[?&]noworker/.test(location.search);
  if (useWorker) {
    worker = new Worker(new URL("./sea.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e) => {
      if (e.data.type === "ready") onReady();
      else if (e.data.type === "hits") onHits(e.data.hits);
    };
    const off = canvas.transferControlToOffscreen();
    worker.postMessage({ type: "init", canvas: off, ...init }, [off]);
    post = (m, transfer) => worker!.postMessage(m, transfer ?? []);
  } else {
    // ไม่มี OffscreenCanvas: โหลดแกนฉาก (three.js) มารันบนหน้าเว็บแทน · ระหว่างโหลดเก็บข้อความไว้ก่อน
    const queue: Send[] = [];
    post = (m) => queue.push(m);
    import("./seaCore").then(({ createSeaCore }) => {
      if (disposed) return;
      const c = createSeaCore({ canvas, ...init, onReady, onHits });
      inline = c;
      post = (m) => {
        const d = m as unknown as Record<string, never>;
        if (m.type === "resize") c.resize(d.width, d.height);
        else if (m.type === "pointer") c.setPointer(d.x, d.y);
        else if (m.type === "scroll") c.setScroll(d.v);
        else if (m.type === "hover") c.setHover(d.i);
        else if (m.type === "bump") c.bump(d.i);
        else if (m.type === "active") c.setActive(d.on);
        else if (m.type === "glyphs") c.setGlyphs(d.images as (HTMLCanvasElement | ImageBitmap)[]);
      };
      queue.forEach((m) => post(m));
    });
  }

  // ตัวอักษร: วาดบนหน้าเว็บ (ใช้ฟอนต์ของเว็บ) แล้วส่งเป็นภาพเข้าไปในฉาก
  const fam = getComputedStyle(document.documentElement).getPropertyValue("--font-pho-glyph").trim() || "serif";
  const sendGlyphs = async () => {
    if (disposed) return;
    const canvases = PHOENICIAN_LETTERS.map((l) => glyphCanvas(l.glyph, fam));
    if (worker) {
      const bmps = await Promise.all(canvases.map((c) => createImageBitmap(c, { imageOrientation: "flipY" })));
      if (!disposed) post({ type: "glyphs", images: bmps }, bmps);
    } else post({ type: "glyphs", images: canvases });
  };
  document.fonts.load(`150px ${fam}`, PHOENICIAN_LETTERS[0].glyph).then(sendGlyphs, sendGlyphs);

  const onLetter = (e: Event) => {
    const d = (e as CustomEvent<{ index: number }>).detail;
    if (typeof d?.index === "number") post({ type: "bump", i: d.index });
  };
  window.addEventListener("pho:hero-letter", onLetter);

  // pointer (-1..1) เทียบกับกรอบ hero
  let hover = -1;
  const ndc = (e: PointerEvent | MouseEvent) => {
    const r = host.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1, h: r.height, w: r.width };
  };
  // ตัวที่ใกล้กล้องที่สุดที่ครอบจุดนั้น (เทียบในหน่วยพิกเซล)
  const pickAt = (p: { x: number; y: number; w: number; h: number }) => {
    let best = -1;
    let bestR = 0;
    for (let i = 0; i < hits.length / 3; i++) {
      const r = hits[i * 3 + 2];
      if (!r) continue;
      const dx = ((p.x - hits[i * 3]) * p.w) / 2;
      const dy = ((p.y - hits[i * 3 + 1]) * p.h) / 2;
      const rp = (r * p.h) / 2;
      if (dx * dx + dy * dy <= rp * rp && rp > bestR) {
        best = i;
        bestR = rp;
      }
    }
    return best;
  };
  const onMove = (e: PointerEvent) => {
    const p = ndc(e);
    post({ type: "pointer", x: p.x, y: p.y });
    const i = pickAt(p);
    if (i !== hover) {
      hover = i;
      document.body.style.cursor = i >= 0 ? "pointer" : "";
      post({ type: "hover", i });
    }
  };
  const onLeave = () => {
    if (hover !== -1) document.body.style.cursor = "";
    hover = -1;
    post({ type: "hover", i: -1 });
  };
  const onClick = (e: MouseEvent) => {
    if ((e.target as Element | null)?.closest?.("a,button")) return;
    const i = pickAt(ndc(e));
    if (i >= 0) triggerHeroLetter(i, "scene");
  };
  const evHost = host.closest(".hero3d") ?? host;
  evHost.addEventListener("pointermove", onMove as EventListener);
  evHost.addEventListener("pointerleave", onLeave);
  evHost.addEventListener("click", onClick as EventListener);

  const onScroll = () => post({ type: "scroll", v: Math.min(1, window.scrollY / Math.max(1, window.innerHeight)) });
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  const ro = new ResizeObserver(() => post({ type: "resize", width: host.clientWidth, height: host.clientHeight }));
  ro.observe(host);

  return {
    setActive: (on) => post({ type: "active", on }),
    dispose: () => {
      disposed = true;
      ro.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pho:hero-letter", onLetter);
      evHost.removeEventListener("pointermove", onMove as EventListener);
      evHost.removeEventListener("pointerleave", onLeave);
      evHost.removeEventListener("click", onClick as EventListener);
      document.body.style.cursor = "";
      if (worker) {
        worker.postMessage({ type: "dispose" });
      } else inline?.dispose();
      canvas.remove();
    },
  };
}
