'use client';
import { useEffect } from 'react';
import { photosWithoutPlaceholder, setPhotoPlaceholders } from '../server/actions';
import { placeholderFromUrl } from './images';

/**
 * Photos uploaded before blurred previews existed get one, quietly, while an admin has the admin
 * page open: up to 200 per visit, made in the browser from each thumbnail. Failures are skipped
 * (the photo just keeps the grey shimmer) and retried on a later visit.
 */
export function usePlaceholderBackfill() {
  useEffect(() => {
    let alive = true;
    const start = setTimeout(() => void backfill().catch(() => {}), 1500);
    async function backfill() {
      const r = await photosWithoutPlaceholder();
      if (!alive || !r.ok || !r.photos.length) return;
      const queue = [...r.photos];
      const done: { id: string; placeholder: string }[] = [];
      const worker = async () => {
        for (let p = queue.shift(); p && alive; p = queue.shift()) {
          try {
            const placeholder = await placeholderFromUrl(p.thumbUrl);
            if (placeholder) done.push({ id: p.id, placeholder });
          } catch {
            // skip; tried again next visit
          }
        }
      };
      await Promise.all(Array.from({ length: 4 }, worker));
      for (let i = 0; alive && i < done.length; i += 50) await setPhotoPlaceholders(done.slice(i, i + 50));
    }
    return () => {
      alive = false;
      clearTimeout(start);
    };
  }, []);
}
