"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type {
  CSSProperties,
  KeyboardEvent,
  PointerEvent,
  WheelEvent,
} from "react";

import type { PublicImage, RunwayDTO, PublicStylingItem } from "../contracts";
import {
  activeIndex,
  clamp,
  depthOf,
  mod,
  pose,
  visibleIndices,
  validAnchor,
  TIGHT_CUTOUT,
} from "../motion/depth";

import styles from "./runway.module.css";

export type RunwayActions = {
  // Adapter: existing server action validates current published context + variant and cart.
  addItem?: (input: {
    lookbookId: string;
    lookKey: string;
    itemKey: string;
    variantId: string;
    quantity: 1;
  }) => Promise<void>;
  interest?: (input: {
    lookbookId: string;
    lookKey: string;
    itemKey: string;
  }) => Promise<void>;
  // Attach existing consent-aware impression observer; return cleanup. Never count hidden cards.
  observeItem?: (
    node: HTMLElement,
    input: { lookbookId: string; lookKey: string; itemKey: string }
  ) => (() => void) | void;
};
const pad = (n: number) => String(n).padStart(2, "0");
const interactive = (target: EventTarget | null) =>
  target instanceof Element &&
  !!target.closest(
    "a,button,input,select,textarea,[contenteditable],[data-editorial]"
  );
const localPath = (s: string | null) =>
  !!s &&
  s.startsWith("/") &&
  !s.startsWith("//") &&
  !s.includes("\\") &&
  !/[\u0000-\u0020]/.test(s);
function Image({
  image,
  className,
  decorative = false,
  sizes,
  eager = false,
}: {
  image: PublicImage;
  className?: string;
  decorative?: boolean;
  sizes: string;
  eager?: boolean;
}) {
  return (
    <img
      className={className}
      src={image.src}
      srcSet={image.sources?.map((s) => `${s.src} ${s.width}w`).join(", ")}
      sizes={sizes}
      width={image.width}
      height={image.height}
      alt={decorative ? "" : image.alt}
      decoding="async"
      loading={eager ? "eager" : "lazy"}
      draggable={false}
    />
  );
}

export function RunwayExperience({
  data,
  actions = {},
  mode = "full",
  href,
  initialIndex = 0,
}: {
  data: RunwayDTO;
  actions?: RunwayActions;
  mode?: "full" | "preview";
  href?: string;
  initialIndex?: number;
}) {
  // Reset position and selection when campaign or locale changes.
  return (
    <Experience
      key={`${data.id}:${data.locale}:${data.countryCode}:${data.looks.map((l) => l.key).join(",")}`}
      data={data}
      actions={actions}
      mode={mode}
      href={href}
      initialIndex={initialIndex}
    />
  );
}
function Experience({
  data,
  actions,
  mode,
  href,
  initialIndex,
}: {
  data: RunwayDTO;
  actions: RunwayActions;
  mode: "full" | "preview";
  href?: string;
  initialIndex: number;
}) {
  const count = data.looks.length,
    loop = data.loop && count >= 3;
  const initial = clamp(
    Number.isFinite(initialIndex) ? Math.round(initialIndex) : 0,
    0,
    Math.max(0, count - 1)
  );
  const [active, setActive] = useState(initial),
    [settled, setSettled] = useState(initial),
    [mobile, setMobile] = useState(false);
  const [dragging, setDragging] = useState(false);
  const stage = useRef<HTMLDivElement>(null),
    panel = useRef<HTMLElement>(null),
    titleId = useId(),
    panelId = useId();
  const layers = useRef(new Map<number, HTMLDivElement>());
  const pos = useRef(initial),
    target = useRef(initial),
    raf = useRef(0),
    last = useRef(0),
    activeRef = useRef(initial);
  const reduced = useRef(false),
    narrow = useRef(false),
    onscreen = useRef(true),
    mounted = useRef(false);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    start: number;
    horizontal: boolean;
  } | null>(null);
  const wheelAt = useRef(0);
  const look = data.looks[active];
  const en = data.locale === "en";
  const tr = (vi: string, english: string) => (en ? english : vi);

  function paint() {
    const el = stage.current;
    if (!el || !count) return;
    const w = el.clientWidth,
      h = el.clientHeight;
    if (!w || !h) return;
    if (el.style.getPropertyValue("--stage-h") !== `${h}px`)
      el.style.setProperty("--stage-h", `${h}px`);
    for (const [index, node] of layers.current) {
      const d = depthOf(index, pos.current, count, loop),
        p = pose(d, count, narrow.current, loop);
      const x = p.x * w,
        y = p.foot * h;
      node.style.opacity = String(p.opacity);
      node.style.zIndex = String(30 - Math.round(d * 10));
      node.style.visibility = p.opacity <= 0.001 ? "hidden" : "visible";
      node.style.transform = `translate3d(${x}px,${y}px,0) scale(${p.height})`;
      node.style.setProperty(
        "--depth-blur",
        `${reduced.current ? 0 : p.blur / p.height}px`
      );
    }
    const next = activeIndex(pos.current, count, loop);
    if (activeRef.current !== next) {
      activeRef.current = next;
      setActive(next);
    }
  }
  function stop() {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = 0;
    last.current = 0;
  }
  function finish() {
    stop();
    pos.current = target.current;
    if (loop && !drag.current) {
      pos.current = mod(pos.current, count);
      target.current = pos.current;
    }
    paint();
    setSettled(activeIndex(pos.current, count, loop));
  }
  function tick(now: number) {
    raf.current = 0;
    if (!mounted.current || !onscreen.current || document.hidden) {
      finish();
      return;
    }
    const dt = last.current ? Math.min(50, now - last.current) : 16;
    last.current = now;
    pos.current += (target.current - pos.current) * (1 - Math.exp(-dt * 0.012));
    paint();
    if (Math.abs(target.current - pos.current) < 0.001) {
      if (drag.current?.horizontal) {
        last.current = 0;
        return;
      }
      finish();
      return;
    }
    raf.current = requestAnimationFrame(tick);
  }
  function move(next: number) {
    if (!count) return;
    target.current = loop ? next : clamp(next, 0, count - 1);
    if (reduced.current || !onscreen.current || document.hidden) {
      finish();
      return;
    }
    if (!raf.current) {
      last.current = 0;
      raf.current = requestAnimationFrame(tick);
    }
  }
  function step(delta: number) {
    move(Math.round(target.current) + delta);
  }
  function cancelGesture() {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (d && stage.current?.hasPointerCapture(d.id))
      stage.current.releasePointerCapture(d.id);
    move(Math.round(target.current));
  }
  useEffect(() => {
    mounted.current = true;
    const el = stage.current;
    if (!el)
      return () => {
        mounted.current = false;
      };
    const mq = matchMedia("(max-width: 760px)"),
      rm = matchMedia("(prefers-reduced-motion: reduce)");
    const resize = () => {
      narrow.current = mq.matches;
      setMobile(mq.matches);
      paint();
    };
    const motion = () => {
      reduced.current = rm.matches;
      if (rm.matches) finish();
    };
    const visibility = () => {
      if (document.hidden) {
        cancelGesture();
        finish();
      }
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    const io = new IntersectionObserver(([entry]) => {
      onscreen.current = entry.isIntersecting;
      if (!entry.isIntersecting) {
        cancelGesture();
        finish();
      }
    });
    io.observe(el);
    mq.addEventListener("change", resize);
    rm.addEventListener("change", motion);
    window.addEventListener("blur", cancelGesture);
    document.addEventListener("visibilitychange", visibility);
    resize();
    motion();
    return () => {
      mounted.current = false;
      stop();
      observer.disconnect();
      io.disconnect();
      mq.removeEventListener("change", resize);
      rm.removeEventListener("change", motion);
      window.removeEventListener("blur", cancelGesture);
      document.removeEventListener("visibilitychange", visibility);
    };
    // Campaign remount is controlled by the outer key; geometry callbacks read refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, loop]);
  useLayoutEffect(() => {
    paint();
  });
  function down(e: PointerEvent<HTMLDivElement>) {
    if (count < 2 || !e.isPrimary || e.button !== 0 || interactive(e.target))
      return;
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      start: target.current,
      horizontal: false,
    };
  }
  function pointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y;
    if (!d.horizontal) {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        drag.current = null;
        return;
      }
      if (Math.abs(dx) < 8) return;
      d.horizontal = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
    }
    move(
      d.start -
        clamp(
          dx / Math.max(150, e.currentTarget.clientWidth * 0.22),
          -1.35,
          1.35
        )
    );
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === e.pointerId) cancelGesture();
  }
  function key(e: KeyboardEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      step(e.key === "ArrowRight" ? 1 : -1);
    }
  }
  function wheel(e: WheelEvent<HTMLDivElement>) {
    // Horizontal trackpad gesture only. Vertical page scroll and pinch zoom remain native.
    if (
      e.ctrlKey ||
      Math.abs(e.deltaX) < Math.max(22, Math.abs(e.deltaY)) ||
      document.activeElement !== e.currentTarget
    )
      return;
    const now = performance.now();
    if (now - wheelAt.current < 340) return;
    wheelAt.current = now;
    step(e.deltaX > 0 ? 1 : -1);
  }
  if (!look) return null;
  const fullHref =
    href && localPath(href)
      ? href
      : `/${encodeURIComponent(data.locale)}/${encodeURIComponent(data.countryCode)}/lookbooks/${encodeURIComponent(data.slug)}`;
  return (
    <section
      className={styles.root}
      data-mode={mode}
      data-theme={data.theme}
      aria-labelledby={titleId}
    >
      <div className={styles.layout}>
        <div
          ref={stage}
          className={styles.stage}
          data-dragging={dragging}
          tabIndex={0}
          aria-label={tr(
            "Trình diễn Lookbook, dùng phím trái phải để đổi Look",
            "Runway, use arrow keys to change looks"
          )}
          onKeyDown={key}
          onPointerDown={down}
          onPointerMove={pointerMove}
          onPointerUp={up}
          onPointerCancel={up}
          onLostPointerCapture={up}
          onWheel={wheel}
        >
          <div className={styles.floor} aria-hidden="true" />
          <div className={styles.models}>
            {visibleIndices(active, count, loop, mobile).map((index) => {
              const model = data.looks[index].model;
              const anchor =
                model.groundAnchor && validAnchor(model.groundAnchor)
                  ? model.groundAnchor
                  : TIGHT_CUTOUT;
              const p = pose(
                depthOf(index, initial, count, loop),
                count,
                false,
                loop
              );
              const css = {
                "--anchor-x": `${-anchor.footX * 100}%`,
                "--anchor-y": `${-anchor.footY * 100}%`,
                "--image-factor": 1 / (anchor.footY - anchor.top),
                "--image-ratio": model.width / model.height,
                "--contact-ratio": Math.min(
                  0.32,
                  ((model.width / model.height) * anchor.subjectWidth * 0.65) /
                    (anchor.footY - anchor.top)
                ),
                "--initial-x": `${p.x * 100}%`,
                "--initial-y": `${p.foot * 100}%`,
                "--initial-scale": p.height,
                "--depth-blur": `${p.blur / p.height}px`,
                opacity: p.opacity,
                zIndex:
                  30 - Math.round(depthOf(index, initial, count, loop) * 10),
              } as CSSProperties;
              return (
                <div
                  key={data.looks[index].key}
                  ref={(node) => {
                    if (node) layers.current.set(index, node);
                    else layers.current.delete(index);
                  }}
                  className={styles.model}
                  style={css}
                  aria-hidden={index !== active}
                >
                  <div className={styles.castShadow} />
                  <div className={styles.contactShadow} />
                  <Image
                    image={model}
                    className={styles.portrait}
                    decorative={index !== active}
                    sizes="(max-width: 760px) 65vw, 430px"
                    eager={index === active || index === mod(active + 1, count)}
                  />
                </div>
              );
            })}
          </div>
          <div className={styles.editorial} data-editorial>
            <p className={styles.eyebrow}>{data.title} · RUNWAY</p>
            <h2 id={titleId}>LOOK {pad(active + 1)}</h2>
            <p className={styles.lookName}>{look.title}</p>
            {look.caption && <p className={styles.caption}>{look.caption}</p>}
            {mode === "preview" ? (
              <a className={styles.primary} href={fullHref}>
                {tr("Khám phá Lookbook", "Explore lookbook")}{" "}
                <span aria-hidden>↗</span>
              </a>
            ) : (
              <button
                className={styles.primary}
                type="button"
                onClick={() => {
                  panel.current?.scrollIntoView({
                    block: "nearest",
                    behavior: reduced.current ? "auto" : "smooth",
                  });
                  panel.current?.focus({ preventScroll: true });
                }}
              >
                {tr("Mua theo Look", "Shop the look")}{" "}
                <span aria-hidden>→</span>
              </button>
            )}
          </div>
          <div className={styles.controls}>
            <button
              type="button"
              aria-label={tr("Look trước", "Previous look")}
              disabled={count < 2 || (!loop && active === 0)}
              onClick={() => step(-1)}
            >
              ←
            </button>
            <span aria-hidden>
              {pad(active + 1)} / {pad(count)}
            </span>
            <button
              type="button"
              aria-label={tr("Look tiếp", "Next look")}
              disabled={count < 2 || (!loop && active === count - 1)}
              onClick={() => step(1)}
            >
              →
            </button>
          </div>
          <span className={styles.sr} aria-live="polite">
            Look {pad(settled + 1)} / {pad(count)}
          </span>
        </div>
        {mode === "full" && (
          <aside
            ref={panel}
            id={panelId}
            tabIndex={-1}
            className={styles.rail}
            aria-label="Shop the look"
          >
            <div className={styles.railHeading}>
              <h3>SHOP THE LOOK</h3>
              <span>
                {pad(active + 1)} / {pad(count)}
              </span>
            </div>
            <div className={styles.cards} key={look.key}>
              {look.items.map((item) => (
                <ProductCard
                  key={item.itemKey}
                  item={item}
                  data={data}
                  lookKey={look.key}
                  actions={actions}
                />
              ))}
            </div>
            {look.items.some((i) => i.type !== "internal") && (
              <p className={styles.notice}>
                {tr(
                  "Phụ kiện bên ngoài không thuộc giỏ hàng BiBae.",
                  "External styling items are not included in the BiBae cart."
                )}
              </p>
            )}
            {look.items.length === 0 && (
              <p className={styles.notice}>
                {tr("Look này chỉ dùng để trình diễn.", "Editorial look only.")}
              </p>
            )}
          </aside>
        )}
      </div>
      <noscript>
        <div className={styles.noScript}>
          {data.looks.map((l) => (
            <article key={l.key}>
              <h3>{l.title}</h3>
              <Image image={l.model} sizes="320px" />
              {l.items.map((i) =>
                i.type === "internal" ? (
                  <p key={i.itemKey}>
                    <a href={i.href}>{i.title}</a>
                  </p>
                ) : i.type === "external" &&
                  i.outboundPath &&
                  localPath(i.outboundPath) ? (
                  <p key={i.itemKey}>
                    <a href={i.outboundPath}>{i.title} ↗</a>
                  </p>
                ) : (
                  <p key={i.itemKey}>{i.title}</p>
                )
              )}
            </article>
          ))}
        </div>
      </noscript>
    </section>
  );
}
function ProductCard({
  item,
  data,
  lookKey,
  actions,
}: {
  item: PublicStylingItem;
  data: RunwayDTO;
  lookKey: string;
  actions: RunwayActions;
}) {
  const ref = useRef<HTMLElement>(null),
    id = useId();
  const [variant, setVariant] = useState(""),
    [status, setStatus] = useState<"idle" | "pending" | "success" | "error">(
      "idle"
    );
  const pending = useRef(false);
  const en = data.locale === "en";
  const tr = (vi: string, english: string) => (en ? english : vi);
  useEffect(() => {
    if (!ref.current || !actions.observeItem) return;
    return (
      actions.observeItem(ref.current, {
        lookbookId: data.id,
        lookKey,
        itemKey: item.itemKey,
      }) || undefined
    );
  }, [actions.observeItem, data.id, lookKey, item.itemKey]);
  const internal = item.type === "internal" ? item : null;
  const selected = internal?.variants.find((v) => v.id === variant);
  const simpleOptions =
    !!internal?.variants.length &&
    internal.variants.length <= 6 &&
    internal.variants.every(
      (v) =>
        v.options.length === 1 &&
        v.options[0].name === internal.variants[0].options[0].name
    ) &&
    new Set(internal.variants.map((v) => v.options[0].value)).size ===
      internal.variants.length;
  const selectVariant = (value: string) => {
    setVariant(value);
    setStatus("idle");
  };
  async function execute() {
    if (pending.current) return;
    const input = { lookbookId: data.id, lookKey, itemKey: item.itemKey };
    const add =
      internal &&
      selected?.availability === "available" &&
      data.commerceState === "ready" &&
      actions.addItem;
    const interest =
      item.type === "concept" && item.interestEnabled && actions.interest;
    if (!add && !interest) return;
    pending.current = true;
    setStatus("pending");
    try {
      if (add && selected)
        await add({ ...input, variantId: selected.id, quantity: 1 });
      else if (interest) await interest(input);
      setStatus("success");
    } catch {
      setStatus("error");
    } finally {
      pending.current = false;
    }
  }
  return (
    <article ref={ref} className={styles.card}>
      <div className={styles.thumb}>
        {item.image && <Image image={item.image} sizes="120px" />}
      </div>
      <div className={styles.cardBody}>
        <h4>
          {internal ? <a href={internal.href}>{item.title}</a> : item.title}
        </h4>
        {internal ? (
          <>
            <p className={styles.price}>
              {data.commerceState === "ready"
                ? selected?.priceLabel ||
                  internal.priceLabel ||
                  tr("Xem giá tại sản phẩm", "See product price")
                : tr("Tạm chưa có giá", "Price unavailable")}
            </p>
            <div className={styles.variantRow}>
              {simpleOptions ? (
                <div
                  className={styles.sizes}
                  role="group"
                  aria-label={tr("Chọn biến thể", "Select variant")}
                >
                  {internal.variants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      aria-pressed={variant === v.id}
                      disabled={
                        v.availability !== "available" ||
                        status === "pending" ||
                        status === "error"
                      }
                      onClick={() => selectVariant(v.id)}
                    >
                      {v.options[0].value}
                    </button>
                  ))}
                </div>
              ) : (
                <>
                  <label className={styles.sr} htmlFor={id}>
                    {tr("Chọn biến thể", "Select variant")}
                  </label>
                  <select
                    id={id}
                    value={variant}
                    disabled={status === "pending" || status === "error"}
                    onChange={(e) => selectVariant(e.target.value)}
                  >
                    <option value="">
                      {tr("Chọn size / màu", "Select size / color")}
                    </option>
                    {internal.variants.map((v) => (
                      <option
                        key={v.id}
                        value={v.id}
                        disabled={v.availability !== "available"}
                      >
                        {v.options.map((o) => o.value).join(" / ") || v.title}
                      </option>
                    ))}
                  </select>
                </>
              )}
              {actions.addItem ? (
                <button
                  type="button"
                  className={styles.bag}
                  aria-label={tr("Thêm vào giỏ", "Add to bag")}
                  disabled={
                    !selected ||
                    selected.availability !== "available" ||
                    data.commerceState !== "ready" ||
                    status === "pending" ||
                    status === "error"
                  }
                  onClick={execute}
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    aria-hidden="true"
                  >
                    <rect x="5" y="8" width="14" height="13" rx="1" />
                    <path d="M9 10V6a3 3 0 0 1 6 0v4" />
                  </svg>
                </button>
              ) : (
                <a href={internal.href}>{tr("Xem sản phẩm", "View product")}</a>
              )}
            </div>
          </>
        ) : item.type === "external" ? (
          <>
            <p className={styles.notice}>
              {item.brand ? `${item.brand} · ` : ""}
              {tr("Phối đồ bên ngoài", "External styling")}
            </p>
            {item.linkState === "active" && localPath(item.outboundPath) ? (
              <a
                className={styles.outbound}
                href={item.outboundPath!}
                target="_blank"
                rel="noopener noreferrer"
              >
                {tr("Xem nơi bán", "Visit retailer")} ↗
              </a>
            ) : (
              <p className={styles.notice}>
                {tr("Chưa có liên kết", "Link unavailable")}
              </p>
            )}
          </>
        ) : item.type === "concept" ? (
          <>
            {item.interestEnabled && actions.interest && (
              <button
                type="button"
                className={styles.outbound}
                onClick={execute}
                disabled={status !== "idle"}
              >
                {tr("Tôi quan tâm", "Interested")}
              </button>
            )}
          </>
        ) : (
          <p className={styles.notice}>{item.description}</p>
        )}
        {status !== "idle" && (
          <p role="status" className={styles.notice}>
            {status === "pending"
              ? tr("Đang xử lý…", "Working…")
              : status === "success"
                ? internal
                  ? tr("Đã thêm vào giỏ", "Added to bag")
                  : tr("Đã ghi nhận", "Interest recorded")
                : tr(
                    "Chưa xác nhận kết quả. Kiểm tra giỏ/trạng thái trước khi thử lại.",
                    "Result unconfirmed. Check status before retrying."
                  )}
          </p>
        )}
      </div>
    </article>
  );
}
