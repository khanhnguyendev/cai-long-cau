'use client';
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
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
  // Full-size photos can be slow on mobile data: spin until this one has arrived.
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const go = useCallback((d: number) => onIndex((index + d + photos.length) % photos.length), [index, onIndex, photos.length]);

  useEffect(() => {
    closeRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, onClose]);

  // Preload neighbours so swiping feels instant.
  useEffect(() => {
    for (const d of [-1, 1]) {
      const n = photos[(index + d + photos.length) % photos.length];
      if (n) new window.Image().src = n.url;
    }
  }, [index, photos]);

  const btn = 'grid size-12 cursor-pointer place-items-center rounded-xl bg-white/10 text-white hover:bg-white/25';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Ảnh ${index + 1}/${photos.length} – ${title}`}
      className="lightbox-in fixed inset-0 z-50 flex flex-col bg-[#0b0c0d] text-white"
      onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
      onPointerUp={(e) => {
        const s = swipe.current;
        swipe.current = null;
        if (!s) return;
        const dx = e.clientX - s.x;
        const dy = e.clientY - s.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
        else if (dy > 90 && Math.abs(dy) > Math.abs(dx)) onClose();
      }}
    >
      <div className="flex items-center justify-between gap-2 p-3" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
        <span className="px-2 font-title text-lg tabular" aria-live="polite">
          {index + 1} / {photos.length}
        </span>
        <div className="flex gap-2">
          <a href={p.url} target="_blank" rel="noreferrer" className={btn} aria-label="Mở ảnh gốc">
            <Download className="size-5" aria-hidden />
          </a>
          <button ref={closeRef} type="button" className={btn} onClick={onClose} aria-label="Đóng">
            <X className="size-6" aria-hidden />
          </button>
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2">
        <Image
          key={p.id}
          src={p.url}
          width={p.width}
          height={p.height}
          alt={p.caption ?? `Ảnh ${index + 1} – ${title}`}
          unoptimized
          className="photo-in max-h-full w-auto max-w-full select-none object-contain"
          draggable={false}
          onLoad={() => setLoadedId(p.id)}
        />
        {loadedId !== p.id && (
          <span role="status" className="loader-late pointer-events-none absolute inset-0 grid place-items-center">
            <Loader size={40} />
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
        {photos.length > 1 && <span className="mt-1 block text-xs text-white/50 sm:hidden">Vuốt sang trái/phải để xem tiếp</span>}
      </div>
    </div>
  );
}
