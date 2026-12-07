import Image from 'next/image';
import logo from '@/hub/assets/logo.png';
import { cx } from '@/platform/ui/cx';

/** The "Cái Lồng Câu" wordmark. Size it with a height class; width follows the aspect ratio. */
export function Logo({ className, priority }: { className?: string; priority?: boolean }) {
  return <Image src={logo} alt="Cái Lồng Câu" priority={priority} sizes="160px" className={cx('w-auto select-none', className)} draggable={false} />;
}
