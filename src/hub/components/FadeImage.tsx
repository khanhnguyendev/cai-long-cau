'use client';
import Image, { type ImageProps } from 'next/image';
import { useState } from 'react';
import { cx } from '@/platform/ui/cx';

/** next/image that fades and sharpens in once the picture has arrived (pairs with a .skeleton parent). */
export function FadeImage({ className, onLoad, ...props }: ImageProps) {
  const [loaded, setLoaded] = useState(false);
  return (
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
  );
}
