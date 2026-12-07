'use client';
import Image from 'next/image';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import { LoadMore, Loader, useIncremental } from '@/platform/ui/ui';
import { FadeImage } from './FadeImage';
import type { PhotoView } from '../types';

/** Square thumbnail grid (space reserved → no layout shift) + full-screen viewer. */
export function Gallery({ photos, title }: { photos: PhotoView[]; title: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const lastTrigger = useRef<HTMLButtonElement | null>(null);
  // Big albums: 24 thumbnails first, more as you scroll (the viewer still pages through all).
  const { count, hasMore, more } = useIncremental(photos.length, 24);

  return (
    <>
      <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 sm:gap-2">
        {photos.slice(0, count).map((p, i) => (
          <li key={p.id} className="reveal">
            <button
              type="button"
              className="skeleton block aspect-square w-full cursor-pointer overflow-hidden rounded-xl"
              onClick={(e) => {
                lastTrigger.current = e.currentTarget;
                setOpen(i);
              }}
              aria-label={`Xem ảnh ${i + 1}${p.caption ? `: ${p.caption}` : ''}`}
            >
              <FadeImage
                src={p.thumbUrl}
                lqip={p.placeholder}
                width={p.width}
                height={p.height}
                alt=""
                unoptimized
                loading="lazy"
                className="size-full object-cover transition-transform duration-300 hover:scale-105 motion-reduce:transition-none"
              />
            </button>
          </li>
        ))}
      </ul>
      {hasMore && <LoadMore onVisible={more} label="Đang tải thêm ảnh" />}
      {open !== null && (
        <Lightbox
          photos={photos}
          index={open}
          title={title}
          onIndex={setOpen}
          onClose={() => {
            setOpen(null);
            lastTrigger.current?.focus();
          }}
        />
      )}
    </>
  );
}

function Lightbox({
  photos,
  index,
  title,
  onIndex,
  onClose,
}: {
  photos: PhotoView[];
  index: number;
  title: string;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const p = photos[index];
  // Full-size photos can be slow on mobile data. The thumbnail (already loaded by the grid) shows
  // at once underneath, and the full photo fades in over it when it arrives.
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; t: number; axis: 'x' | 'y' | null; dx: number; dy: number } | null>(null);
  const enterFrom = useRef(0);
  const leaving = useRef(false);
  const reduced = useRef(false);

  /** Move the photo (no transition while the finger drives it, a short one when it settles). */
  const setFrame = (transform: string, ms = 0) => {
    const f = frameRef.current;
    if (!f) return;
    f.style.transition = ms ? `transform ${ms}ms var(--ease-out), opacity ${ms}ms var(--ease-out)` : 'none';
    f.style.transform = transform;
  };
  const setDim = (alpha: number, ms = 0) => {
    const r = rootRef.current;
    if (!r) return;
    r.style.transition = ms ? `background-color ${ms}ms var(--ease-out)` : 'none';
    r.style.backgroundColor = `rgb(11 12 13 / ${alpha})`;
  };

  /** Next/previous: the photo slides out the way it is going, the new one slides in after it. */
  const go = useCallback(
    (d: 1 | -1) => {
      if (photos.length < 2 || leaving.current) return;
      const next = (index + d + photos.length) % photos.length;
      const f = frameRef.current;
      if (reduced.current || !f) return onIndex(next);
      leaving.current = true;
      f.style.transition = 'transform 160ms var(--ease-in), opacity 160ms var(--ease-in)';
      f.style.transform = `translateX(${-d * f.offsetWidth}px)`;
      f.style.opacity = '0';
      setTimeout(() => {
        leaving.current = false;
        enterFrom.current = d;
        onIndex(next);
      }, 150);
    },
    [index, onIndex, photos.length],
  );

  const close = useCallback(() => {
    const f = frameRef.current;
    if (reduced.current || !f) return onClose();
    setFrame(`translateY(${f.offsetHeight * 0.6}px) scale(0.9)`, 180);
    f.style.opacity = '0';
    setDim(0, 180);
    setTimeout(onClose, 160);
  }, [onClose]);

  // A new photo enters from the side it was swiped in from.
  useLayoutEffect(() => {
    const f = frameRef.current;
    const d = enterFrom.current;
    enterFrom.current = 0;
    if (!f) return;
    if (!d) {
      setFrame('none');
      f.style.opacity = '1';
      return;
    }
    setFrame(`translateX(${d * 30}%)`);
    f.style.opacity = '0';
    void f.offsetWidth; // commit the start position before transitioning from it
    setFrame('none', 220);
    f.style.opacity = '1';
  }, [index]);

  useEffect(() => {
    reduced.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    closeRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, close]);

  // Preload neighbours so swiping feels instant.
  useEffect(() => {
    for (const d of [-1, 1]) {
      const n = photos[(index + d + photos.length) % photos.length];
      if (n) new window.Image().src = n.url;
    }
  }, [index, photos]);

  // The photo follows the finger: sideways to page, down to close (the backdrop clears as it goes).
  const onPointerDown = (e: React.PointerEvent) => {
    if (drag.current) {
      // a second finger (pinch): let the browser have it
      drag.current = null;
      setFrame('none', 200);
      setDim(1, 200);
      return;
    }
    if (e.button !== 0 || leaving.current) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), axis: null, dx: 0, dy: 0 };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.axis) {
      if (Math.hypot(dx, dy) < 8) return;
      d.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    d.dx = dx;
    d.dy = dy;
    if (d.axis === 'x') {
      setFrame(`translateX(${photos.length > 1 ? dx : dx * 0.25}px)`);
    } else {
      const y = Math.max(0, dy);
      setFrame(`translateY(${y}px) scale(${1 - Math.min(y, 400) / 2000})`);
      setDim(1 - Math.min(y / 500, 0.6));
    }
  };
  const onPointerEnd = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    if (!d.axis) return;
    const ms = performance.now() - d.t;
    if (e.type === 'pointerup' && d.axis === 'x') {
      const flick = Math.abs(d.dx) / ms > 0.5 && Math.abs(d.dx) > 20;
      if (photos.length > 1 && (Math.abs(d.dx) > 70 || flick)) return go(d.dx < 0 ? 1 : -1);
    }
    if (e.type === 'pointerup' && d.axis === 'y') {
      const flick = d.dy / ms > 0.5 && d.dy > 30;
      if (d.dy > 110 || flick) return close();
    }
    setFrame('none', 220);
    setDim(1, 220);
  };

  const btn = 'grid size-12 cursor-pointer place-items-center rounded-xl bg-white/10 text-white hover:bg-white/25';

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Ảnh ${index + 1}/${photos.length} – ${title}`}
      className="lightbox-in fixed inset-0 z-50 flex flex-col bg-[#0b0c0d] text-white"
    >
      <div className="flex items-center justify-between gap-2 p-3" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
        <span className="px-2 font-title text-lg tabular" aria-live="polite">
          {index + 1} / {photos.length}
        </span>
        <div className="flex gap-2">
          <a href={p.url} target="_blank" rel="noreferrer" className={btn} aria-label="Mở ảnh gốc">
            <Download className="size-5" aria-hidden />
          </a>
          <button ref={closeRef} type="button" className={btn} onClick={close} aria-label="Đóng">
            <X className="size-6" aria-hidden />
          </button>
        </div>
      </div>
      <div
        className="relative min-h-0 flex-1 touch-pinch-zoom select-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        <div ref={frameRef} className="absolute inset-y-0 inset-x-2 will-change-transform">
          <Image
            key={`t${p.id}`}
            src={p.thumbUrl}
            width={p.width}
            height={p.height}
            alt=""
            aria-hidden
            unoptimized
            className="absolute inset-0 size-full object-contain"
            draggable={false}
          />
          <Image
            key={p.id}
            src={p.url}
            width={p.width}
            height={p.height}
            alt={p.caption ?? `Ảnh ${index + 1} – ${title}`}
            unoptimized
            data-loaded={loadedId === p.id || undefined}
            className="lightbox-full absolute inset-0 size-full object-contain"
            draggable={false}
            onLoad={() => setLoadedId(p.id)}
          />
        </div>
        {loadedId !== p.id && (
          <span role="status" className="loader-late pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
            <span className="grid size-10 place-items-center rounded-full bg-black/50">
              <Loader size={24} />
            </span>
            <span className="sr-only">Đang tải ảnh</span>
          </span>
        )}
        {photos.length > 1 && (
          <>
            <button type="button" className={`${btn} absolute left-2 top-1/2 -translate-y-1/2 max-sm:hidden`} onClick={() => go(-1)} aria-label="Ảnh trước">
              <ChevronLeft className="size-6" aria-hidden />
            </button>
            <button type="button" className={`${btn} absolute right-2 top-1/2 -translate-y-1/2 max-sm:hidden`} onClick={() => go(1)} aria-label="Ảnh sau">
              <ChevronRight className="size-6" aria-hidden />
            </button>
          </>
        )}
      </div>
      <div className="min-h-16 p-4 text-center text-sm text-white/85" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
        {p.caption}
        {photos.length > 1 && <span className="mt-1 block text-xs text-white/50 sm:hidden">Vuốt sang trái/phải để xem tiếp, kéo xuống để đóng</span>}
      </div>
    </div>
  );
}
