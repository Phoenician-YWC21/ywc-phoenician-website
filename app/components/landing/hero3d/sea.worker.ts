/// <reference lib="webworker" />
import { createSeaCore, type SeaCore } from "./seaCore";

/** ฉาก 3D ทั้งหมดรันใน worker นี้: คอมไพล์ shader และวาดทุกเฟรมไม่บล็อก main thread ของหน้าเว็บ */
let core: SeaCore | null = null;

self.onmessage = (e: MessageEvent) => {
  const m = e.data;
  if (m.type === "init") {
    core = createSeaCore({
      canvas: m.canvas as OffscreenCanvas,
      width: m.width,
      height: m.height,
      dpr: m.dpr,
      reduced: m.reduced,
      normalsUrl: m.normalsUrl,
      onReady: () => self.postMessage({ type: "ready" }),
      onHits: (hits) => self.postMessage({ type: "hits", hits }, [hits.buffer]),
    });
    return;
  }
  if (!core) return;
  if (m.type === "resize") core.resize(m.width, m.height);
  else if (m.type === "pointer") core.setPointer(m.x, m.y);
  else if (m.type === "scroll") core.setScroll(m.v);
  else if (m.type === "hover") core.setHover(m.i);
  else if (m.type === "bump") core.bump(m.i);
  else if (m.type === "active") core.setActive(m.on);
  else if (m.type === "glyphs") core.setGlyphs(m.images);
  else if (m.type === "dispose") {
    core.dispose();
    core = null;
    self.close();
  }
};
