'use client';
import Image, { type ImageProps } from 'next/image';
import { useState } from 'react';
import { cx } from '@/platform/ui/cx';

/**
 * next/image that fades and sharpens in once the picture has arrived (pairs with a .skeleton parent).
 * With `lqip` (a tiny data: URL of the same photo) the wait shows the photo's own colours, blurred,
 * instead of the grey shimmer.
 */
export function FadeImage({ className, onLoad, lqip, ...props }: ImageProps & { lqip?: string | null }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <>
      {lqip && <Lqip src={lqip} />}
      <Image
        {...props}
        alt={props.alt}
        decoding="async"
        className={cx('img-fade', className)}
        data-loaded={loaded || undefined}
        onLoad={(e) => {
          setLoaded(true);
          onLoad?.(e);
        }}
      />
    </>
  );
}

/** The blurred preview layer; its parent must be positioned and clip (e.g. .skeleton). */
export function Lqip({ src }: { src: string }) {
  return <span aria-hidden className="lqip" style={{ backgroundImage: `url("${src}")` }} />;
}
