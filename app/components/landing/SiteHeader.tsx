"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BrandMark } from "./BrandMark";
import { LuMenu, LuX } from "react-icons/lu";

const NAV_LINKS = [
  { href: "#civilization", label: "อารยธรรม" },
  { href: "#alphabet", label: "ตัวอักษร" },
  { href: "#legacy", label: "มรดกสู่โลก" },
  { href: "#facts", label: "เกร็ดน่ารู้" },
  { href: "#try", label: "เขียนชื่อ" },
  { href: "#members", label: "สมาชิกบ้าน" },
];

export function SiteHeader() {
  const headerRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [wide, setWide] = useState(true);
  const [measured, setMeasured] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeHref, setActiveHref] = useState<string | null>(null);
  const wideRef = useRef(true);
  const measuredRef = useRef(false);
  const lastWidthRef = useRef(0);

  const supportsPopover = useCallback(
    () =>
      typeof HTMLElement !== "undefined" &&
      Object.hasOwn(HTMLElement.prototype, "popover"),
    []
  );

  const closeMenu = useCallback(() => {
    const menu = menuRef.current;
    if (menu && supportsPopover() && menu.matches(":popover-open")) {
      menu.hidePopover();
    }
    setMenuOpen(false);
  }, [supportsPopover]);

  // section นอกจอใช้ content-visibility:auto (ข้าม layout ก่อนภาพแรก) แต่ความสูงยังเป็นค่าประมาณ
  // ก่อนกดลิงก์ในหน้า (#...) ให้วาดทุก section จริงก่อน smooth scroll จะได้หยุดตรงหัว section
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href^="#"]');
      if (a) document.documentElement.classList.add("cv-off");
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const ids = NAV_LINKS.map((l) => l.href.slice(1));
    const sections = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (sections.length === 0) return;

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          setActiveHref(`#${visible[0].target.id}`);
        }
      },
      { rootMargin: "-20% 0px -65% 0px", threshold: 0 }
    );
    sections.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const header = headerRef.current;
    const menu = menuRef.current;
    if (!header || !menu) return;

    let raf = 0;

    const measure = () => {
      const currentWidth = header.clientWidth;
      if (!wideRef.current && currentWidth <= lastWidthRef.current && measuredRef.current) {
        return;
      }
      lastWidthRef.current = currentWidth;

      const hasPopover = supportsPopover();
      const wasOpen = hasPopover && menu.matches(":popover-open");

      header.classList.add("is-measuring", "is-wide");
      menu.removeAttribute("popover");

      const fits = header.scrollWidth <= header.clientWidth + 1;

      if (fits) {
        wideRef.current = true;
        setWide(true);
        setMenuOpen(false);
      } else {
        wideRef.current = false;
        header.classList.remove("is-wide");
        setWide(false);
        if (hasPopover) {
          menu.setAttribute("popover", "auto");
          if (wasOpen) {
            menu.showPopover();
          }
        }
      }

      measuredRef.current = true;
      setMeasured(true);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        header.classList.remove("is-measuring");
      });
    };

    const onToggle = (e: Event) => {
      const next = (e as ToggleEvent).newState === "open";
      setMenuOpen(next);
    };
    menu.addEventListener("toggle", onToggle);

    const ro = new ResizeObserver(() => measure());
    ro.observe(header);
    ro.observe(menu);
    measure();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      menu.removeEventListener("toggle", onToggle);
    };
  }, [supportsPopover]);

  const handleToggleFallback = () => {
    if (!supportsPopover()) {
      setMenuOpen((prev) => !prev);
    }
  };

  return (
    <header
      ref={headerRef}
      className={[
        "navigation",
        wide ? "is-wide" : "",
        measured ? "is-measured" : "",
        scrolled ? "is-scrolled" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <BrandMark onClick={closeMenu} />

      <nav className="site-nav" aria-label="เมนูหลัก">
        <button
          className="nav-menu-btn"
          type="button"
          popoverTarget="site-menu"
          popoverTargetAction="toggle"
          aria-controls="site-menu"
          aria-expanded={menuOpen}
          onClick={handleToggleFallback}
        >
          {menuOpen ? (
            <LuX className="nav-menu-icon" size={16} strokeWidth={2} aria-hidden="true" />
          ) : (
            <LuMenu className="nav-menu-icon" size={16} strokeWidth={2} aria-hidden="true" />
          )}
          <span>เมนู</span>
        </button>

        <ul
          id="site-menu"
          ref={menuRef}
          className={`site-menu${menuOpen ? " is-open" : ""}`}
        >
          {NAV_LINKS.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                aria-current={activeHref === link.href ? "location" : undefined}
                onClick={closeMenu}
              >
                {link.label}
              </a>
            </li>
          ))}
          <li className="site-menu-cta-item">
            <a
              className="site-menu-cta"
              href="#alphabet"
              onClick={closeMenu}
            >
              สำรวจตัวอักษร{" "}
              <span className="glyph" aria-hidden="true">
                𐤁
              </span>
            </a>
          </li>
        </ul>
      </nav>

      <a className="nav-action" href="#alphabet">
        สำรวจตัวอักษร{" "}
        <span className="glyph" aria-hidden="true">
          𐤁
        </span>
      </a>
    </header>
  );
}
