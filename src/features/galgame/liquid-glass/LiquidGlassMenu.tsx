import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { CaretDownIcon } from "@phosphor-icons/react";
import { desktop } from "@/features/galgame/library";
import { useLiquidGlassCore, type LiquidGlassCore } from "./loader";

export type GlassMenuItem =
  | {
      kind: "action";
      id: string;
      label: string;
      description?: string;
      icon?: ReactNode;
      disabled?: boolean;
      onSelect: () => void;
    }
  | {
      kind: "link";
      id: string;
      label: string;
      description?: string;
      icon?: ReactNode;
      href: string;
      externalLabel?: string;
      onSelect?: () => void;
    }
  | {
      kind: "status";
      id: string;
      label: string;
    };

type MenuPlacement = {
  left: number;
  top: number;
  width: number;
  anchorHeight: number;
  side: "top" | "bottom";
  maxHeight: number;
};

function computeMenuPlacement(
  trigger: HTMLElement,
  minWidth: number,
  align: "left" | "right",
  preferredSide: "top" | "bottom",
): MenuPlacement {
  const rect = trigger.getBoundingClientRect();
  const width = Math.min(
    Math.max(minWidth, rect.width),
    Math.max(minWidth, window.innerWidth - 16),
  );
  const rawLeft = align === "right" ? rect.right - width : rect.left;
  const left = Math.max(8, Math.min(rawLeft, window.innerWidth - width - 8));
  const spaceBelow = window.innerHeight - rect.bottom - 12;
  const spaceAbove = rect.top - 12;
  const openAbove =
    preferredSide === "top"
      ? spaceAbove >= 160 || spaceAbove > spaceBelow
      : spaceBelow < 210 && spaceAbove > spaceBelow;
  return {
    left,
    top: openAbove ? rect.top - 10 : rect.bottom + 10,
    width,
    anchorHeight: rect.height || 40,
    side: openAbove ? "top" : "bottom",
    maxHeight: Math.max(
      140,
      Math.min(340, openAbove ? spaceAbove - 10 : spaceBelow - 10),
    ),
  };
}

function MenuItemsList({
  menuId,
  menuAriaLabel,
  items,
  maxHeight,
  onClose,
}: {
  menuId: string;
  menuAriaLabel: string;
  items: GlassMenuItem[];
  maxHeight: number;
  onClose: (restoreFocus?: boolean) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  function moveFocus(step: number) {
    const nodes = Array.from(
      listRef.current?.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not(:disabled)',
      ) ?? [],
    );
    if (!nodes.length) return;
    const current = nodes.indexOf(document.activeElement as HTMLElement);
    const nextIndex =
      current === -1
        ? step > 0
          ? 0
          : nodes.length - 1
        : (current + step + nodes.length) % nodes.length;
    nodes[nextIndex]?.focus();
  }

  function handleItemKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose(true);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      moveFocus(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      moveFocus(-1);
    } else if (event.key === "Home") {
      event.preventDefault();
      const first = listRef.current?.querySelector<HTMLElement>(
        '[role="menuitem"]:not(:disabled)',
      );
      first?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      const nodes = Array.from(
        listRef.current?.querySelectorAll<HTMLElement>(
          '[role="menuitem"]:not(:disabled)',
        ) ?? [],
      );
      nodes[nodes.length - 1]?.focus();
    }
  }

  let animIndex = 0;

  return (
    <div
      id={menuId}
      ref={listRef}
      className="gg-glass-menu-list"
      role="menu"
      aria-label={menuAriaLabel}
      style={{ maxHeight: `${maxHeight}px` }}
    >
      {items.map((item) => {
        if (item.kind === "status") {
          return (
            <span
              key={item.id}
              className="gg-glass-menu-status"
              role="status"
            >
              {item.label}
            </span>
          );
        }
        const idx = animIndex++;
        if (item.kind === "link") {
          return (
            <a
              key={item.id}
              href={item.href}
              role="menuitem"
              className="gg-glass-menu-item"
              style={{ "--glass-i": idx } as CSSProperties}
              aria-label={item.externalLabel || item.label}
              title={item.externalLabel || item.label}
              target="_blank"
              rel="noreferrer"
              onKeyDown={handleItemKeyDown}
              onClick={(event) => {
                item.onSelect?.();
                onClose(false);
                if (!desktop) return;
                event.preventDefault();
                void import("@tauri-apps/plugin-opener")
                  .then(({ openUrl }) => openUrl(item.href))
                  .catch(() => {
                    window.alert("未能打开浏览器，请访问：" + item.href);
                  });
              }}
            >
              {item.icon && (
                <span className="gg-glass-menu-icon">{item.icon}</span>
              )}
              <span className="gg-glass-menu-copy">
                <strong>{item.label}</strong>
                {item.description && <small>{item.description}</small>}
              </span>
            </a>
          );
        }
        return (
          <button
            key={item.id}
            type="button"
            role="menuitem"
            className="gg-glass-menu-item"
            style={{ "--glass-i": idx } as CSSProperties}
            disabled={item.disabled}
            onKeyDown={handleItemKeyDown}
            onClick={() => {
              onClose(false);
              item.onSelect();
            }}
          >
            {item.icon && (
              <span className="gg-glass-menu-icon">{item.icon}</span>
            )}
            <span className="gg-glass-menu-copy">
              <strong>{item.label}</strong>
              {item.description && <small>{item.description}</small>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function LiquidGlassMenuWithCore({
  core,
  triggerContent,
  triggerClassName,
  triggerAriaLabel,
  menuAriaLabel,
  showCaret,
  items,
  open,
  ending,
  placement,
  menuId,
  triggerRef,
  popupRef,
  onToggle,
  onClose,
}: {
  core: LiquidGlassCore;
  triggerContent: ReactNode;
  triggerClassName: string;
  triggerAriaLabel?: string;
  menuAriaLabel: string;
  showCaret: boolean;
  items: GlassMenuItem[];
  open: boolean;
  ending: boolean;
  placement: MenuPlacement;
  menuId: string;
  triggerRef: React.RefObject<HTMLButtonElement>;
  popupRef: React.RefObject<HTMLDivElement>;
  onToggle: () => void;
  onClose: (restoreFocus?: boolean) => void;
}) {
  const popup = core.useGlassPopup({ matchWidth: false, tempo: "quick" });
  const { GlassPopupAnchor, GlassPopupSurface } = core;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={triggerClassName}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open || ending ? menuId : undefined}
        aria-label={triggerAriaLabel}
        data-glass-host=""
        onClick={onToggle}
      >
        <GlassPopupAnchor popup={popup} />
        {triggerContent}
        {showCaret && (
          <CaretDownIcon
            size={13}
            className="gg-glass-menu-caret"
            aria-hidden="true"
          />
        )}
      </button>
      {(open || ending) &&
        createPortal(
          <div
            ref={popupRef}
            className="gg-glass-menu-popup"
            data-glass-popup=""
            data-glass-skip=""
            data-open={open && !ending ? "" : undefined}
            data-ending-style={ending ? "" : undefined}
            data-side={placement.side}
            style={
              {
                left: `${placement.left}px`,
                top: `${placement.top}px`,
                width: `${placement.width}px`,
                "--anchor-height": `${placement.anchorHeight}px`,
              } as CSSProperties
            }
          >
            <GlassPopupSurface popup={popup} />
            <MenuItemsList
              menuId={menuId}
              menuAriaLabel={menuAriaLabel}
              items={items}
              maxHeight={placement.maxHeight}
              onClose={onClose}
            />
          </div>,
          document.body,
        )}
    </>
  );
}

export function LiquidGlassMenu({
  triggerContent,
  triggerClassName = "gg-button gg-secondary",
  triggerAriaLabel,
  menuAriaLabel,
  showCaret = true,
  align = "right",
  preferredSide = "bottom",
  minWidth = 220,
  items,
  className = "",
}: {
  triggerContent: ReactNode;
  triggerClassName?: string;
  triggerAriaLabel?: string;
  menuAriaLabel: string;
  showCaret?: boolean;
  align?: "left" | "right";
  preferredSide?: "top" | "bottom";
  minWidth?: number;
  items: GlassMenuItem[];
  className?: string;
}) {
  const core = useLiquidGlassCore();
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const exitTimerRef = useRef(0);
  const [open, setOpen] = useState(false);
  const [ending, setEnding] = useState(false);
  const [placement, setPlacement] = useState<MenuPlacement>({
    left: 0,
    top: 0,
    width: minWidth,
    anchorHeight: 40,
    side: preferredSide,
    maxHeight: 280,
  });

  const updatePlacement = useCallback(() => {
    if (!triggerRef.current) return;
    setPlacement(
      computeMenuPlacement(
        triggerRef.current,
        minWidth,
        align,
        preferredSide,
      ),
    );
  }, [minWidth, align, preferredSide]);

  const openMenu = useCallback(() => {
    window.clearTimeout(exitTimerRef.current);
    setEnding(false);
    updatePlacement();
    setOpen(true);
  }, [updatePlacement]);

  const closeMenu = useCallback(
    (restoreFocus = false) => {
      if (!open && !ending) return;
      if (restoreFocus) triggerRef.current?.focus();
      if (!core) {
        setOpen(false);
        setEnding(false);
        return;
      }
      setEnding(true);
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = window.setTimeout(() => {
        setOpen(false);
        setEnding(false);
      }, 280);
    },
    [open, ending, core],
  );

  useEffect(() => () => window.clearTimeout(exitTimerRef.current), []);

  useEffect(() => {
    if (!ending || !popupRef.current) return undefined;
    const node = popupRef.current;
    const handleDone = (event: Event) => {
      if (
        event.target instanceof Element &&
        event.target.hasAttribute("data-glass-hold")
      ) {
        window.clearTimeout(exitTimerRef.current);
        setOpen(false);
        setEnding(false);
      }
    };
    node.addEventListener("animationend", handleDone);
    node.addEventListener("animationcancel", handleDone);
    return () => {
      node.removeEventListener("animationend", handleDone);
      node.removeEventListener("animationcancel", handleDone);
    };
  }, [ending]);

  useLayoutEffect(() => {
    if (!open || ending) return undefined;
    updatePlacement();
    window.addEventListener("resize", updatePlacement, { passive: true });
    window.addEventListener("scroll", updatePlacement, {
      passive: true,
      capture: true,
    });
    return () => {
      window.removeEventListener("resize", updatePlacement);
      window.removeEventListener("scroll", updatePlacement, { capture: true });
    };
  }, [open, ending, updatePlacement]);

  useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        triggerRef.current?.contains(target) ||
        popupRef.current?.contains(target)
      )
        return;
      closeMenu(false);
    }
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu(true);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, closeMenu]);

  return (
    <div className={`gg-glass-menu-root ${className}`.trim()}>
      {core ? (
        <LiquidGlassMenuWithCore
          core={core}
          triggerContent={triggerContent}
          triggerClassName={triggerClassName}
          triggerAriaLabel={triggerAriaLabel}
          menuAriaLabel={menuAriaLabel}
          showCaret={showCaret}
          items={items}
          open={open}
          ending={ending}
          placement={placement}
          menuId={menuId}
          triggerRef={triggerRef}
          popupRef={popupRef}
          onToggle={() => (open && !ending ? closeMenu(false) : openMenu())}
          onClose={closeMenu}
        />
      ) : (
        <>
          <button
            ref={triggerRef}
            type="button"
            className={triggerClassName}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-controls={open ? menuId : undefined}
            aria-label={triggerAriaLabel}
            onClick={() => (open ? closeMenu(false) : openMenu())}
          >
            {triggerContent}
            {showCaret && (
              <CaretDownIcon
                size={13}
                className="gg-glass-menu-caret"
                aria-hidden="true"
              />
            )}
          </button>
          {open &&
            createPortal(
              <div
                ref={popupRef}
                className="gg-glass-menu-popup"
                data-glass-popup=""
                data-glass-off=""
                data-open=""
                data-side={placement.side}
                style={{
                  left: `${placement.left}px`,
                  top: `${placement.top}px`,
                  width: `${placement.width}px`,
                }}
              >
                <MenuItemsList
                  menuId={menuId}
                  menuAriaLabel={menuAriaLabel}
                  items={items}
                  maxHeight={placement.maxHeight}
                  onClose={closeMenu}
                />
              </div>,
              document.body,
            )}
        </>
      )}
    </div>
  );
}
