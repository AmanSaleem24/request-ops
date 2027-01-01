"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type KeyboardEvent, type ReactNode } from "react";
import { SignOutButton } from "@clerk/nextjs";
import { Wordmark } from "./wordmark";
import { StaffNav, StaffBreadcrumb, StaffDetailBackLink } from "./staff-location";
import styles from "./prototype.module.css";

const MIN_WIDTH = 176;
const MAX_WIDTH = 340;
const WIDTH_KEY = "servops.staff-sidebar-width";
const COLLAPSED_KEY = "servops.staff-sidebar-collapsed";

function clampWidth(value: number) {
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(value)));
}

export function StaffWorkspaceShell({ email, children }: { email: string; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [width, setWidth] = useState<number | null>(null);
  const [measuredWidth, setMeasuredWidth] = useState(218);
  const sidebarRef = useRef<HTMLElement>(null);
  const dragStart = useRef<{ x: number; width: number } | null>(null);
  const currentWidth = useRef<number | null>(null);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try {
        const savedWidth = Number(window.localStorage.getItem(WIDTH_KEY));
        if (savedWidth >= MIN_WIDTH && savedWidth <= MAX_WIDTH) {
          setWidth(savedWidth);
          currentWidth.current = savedWidth;
        }
        setCollapsed(window.localStorage.getItem(COLLAPSED_KEY) === "true");
      } catch {
        // Sidebar controls still work when browser storage is unavailable.
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const sidebar = sidebarRef.current;
    if (!sidebar) return;
    const observer = new ResizeObserver(() => setMeasuredWidth(Math.round(sidebar.getBoundingClientRect().width)));
    observer.observe(sidebar);
    return () => observer.disconnect();
  }, []);

  function saveWidth(nextWidth: number) {
    const next = clampWidth(nextWidth);
    currentWidth.current = next;
    setWidth(next);
    try { window.localStorage.setItem(WIDTH_KEY, String(next)); } catch { /* Storage is optional. */ }
  }

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    try { window.localStorage.setItem(COLLAPSED_KEY, String(next)); } catch { /* Storage is optional. */ }
  }

  function startResize(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    dragStart.current = { x: event.clientX, width: sidebarRef.current?.getBoundingClientRect().width ?? 218 };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function moveResize(event: PointerEvent<HTMLDivElement>) {
    if (!dragStart.current) return;
    const next = clampWidth(dragStart.current.width + event.clientX - dragStart.current.x);
    currentWidth.current = next;
    setWidth(next);
  }

  function finishResize() {
    if (!dragStart.current) return;
    dragStart.current = null;
    if (currentWidth.current !== null) saveWidth(currentWidth.current);
  }

  function resizeWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    const base = currentWidth.current ?? sidebarRef.current?.getBoundingClientRect().width ?? 218;
    if (event.key === "ArrowLeft") saveWidth(base - 10);
    else if (event.key === "ArrowRight") saveWidth(base + 10);
    else if (event.key === "Home") saveWidth(MIN_WIDTH);
    else if (event.key === "End") saveWidth(MAX_WIDTH);
    else return;
    event.preventDefault();
  }

  const initials = email.slice(0, 2).toUpperCase();
  const workspaceStyle = width === null ? undefined : { "--sidebar-expanded-width": `${width}px` } as CSSProperties;

  return <div className={`${styles.workspace} ${collapsed ? styles["workspace-collapsed"] : ""}`} style={workspaceStyle}>
    <aside ref={sidebarRef} id="staff-sidebar" className={styles.sidebar} aria-label="Staff navigation">
      <div className={styles["sidebar-top"]}>
        <Wordmark href="/staff" />
      </div>
      <div className={styles["sidebar-nav-heading"]}>
        <p className={styles["nav-caption"]}>WORKSPACE</p>
        <button type="button" className={styles["sidebar-toggle"]} onClick={toggleCollapsed} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-controls="staff-sidebar" aria-expanded={!collapsed} title={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true"><rect x="1.5" y="2" width="15" height="14" rx="2" stroke="currentColor" strokeWidth="1.5" /><path d="M6 2v14" stroke="currentColor" strokeWidth="1.5" /><path d={collapsed ? "m10 6 3 3-3 3" : "m12 6-3 3 3 3"} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>
      <StaffNav />
      <div className={styles["sidebar-footer"]}>
        <div className={styles["staff-profile"]}><span className={styles["staff-avatar"]} aria-hidden="true">{initials}</span><span className={styles["profile-copy"]}>{email}<small>Staff account</small></span></div>
        <SignOutButton redirectUrl="/staff/sign-in"><button type="button" className={styles["sidebar-signout"]} aria-label="Sign out" title="Sign out"><span className={styles["sidebar-signout-icon"]} aria-hidden="true">↪</span><span className={styles["sidebar-signout-label"]}>Sign out</span></button></SignOutButton>
      </div>
      <div className={styles["sidebar-resize"]} role="separator" aria-label="Resize sidebar" aria-controls="staff-sidebar" aria-orientation="vertical" aria-valuemin={MIN_WIDTH} aria-valuemax={MAX_WIDTH} aria-valuenow={collapsed ? MIN_WIDTH : measuredWidth} tabIndex={collapsed ? -1 : 0} title="Drag to resize; use arrow keys when focused" onPointerDown={startResize} onPointerMove={moveResize} onPointerUp={finishResize} onPointerCancel={finishResize} onKeyDown={resizeWithKeyboard} onDoubleClick={() => { currentWidth.current = null; setWidth(null); try { window.localStorage.removeItem(WIDTH_KEY); } catch { /* Storage is optional. */ } }} />
    </aside>
    <div className={styles["workspace-body"]}><header className={styles["workspace-header"]}><StaffBreadcrumb /><div className={styles["header-actions"]}><StaffDetailBackLink /><span className={styles["header-account"]}>{email}</span><SignOutButton redirectUrl="/staff/sign-in"><button type="button" className={styles["header-signout"]}>Sign out</button></SignOutButton></div></header><main id="main" className={styles["workspace-main"]}>{children}</main></div>
  </div>;
}
