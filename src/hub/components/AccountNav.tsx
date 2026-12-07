import Image from 'next/image';
import Link from 'next/link';
import { Settings2, UserRound } from 'lucide-react';
import { getViewer, type Viewer } from '../server/account';
import { Avatar } from './Avatar';

/** The viewer's face: their Google photo, else a name disc. */
export function ViewerFace({ v, size = 32 }: { v: Viewer; size?: number }) {
  const name = v.person?.name ?? v.name ?? v.email;
  if (v.avatarUrl) {
    return (
      <Image
        src={v.avatarUrl}
        alt=""
        width={size}
        height={size}
        unoptimized
        referrerPolicy="no-referrer"
        className="shrink-0 rounded-full bg-surface-2 object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return <Avatar name={name} size={size >= 56 ? 'lg' : 'sm'} />;
}

const pill = 'inline-flex min-h-11 shrink-0 items-center whitespace-nowrap gap-2 rounded-full px-3 text-sm font-semibold transition-colors duration-150 hover:bg-surface-2';

/** Signed in: face + name to /me, plus Quản trị for admins. Signed out: Đăng nhập. */
export async function AccountNav({ admin = true }: { admin?: boolean }) {
  const v = await getViewer();
  if (!v) {
    return (
      <Link href="/me" className={pill}>
        <UserRound className="size-4" aria-hidden />
        Đăng nhập
      </Link>
    );
  }
  const waiting = v.status !== 'approved';
  return (
    <span className="flex items-center gap-1">
      {admin && v.isAdmin && (
        <Link href="/admin" className={pill}>
          <Settings2 className="size-4" aria-hidden />
          Quản trị
        </Link>
      )}
      <Link href="/me" className={`${pill} pl-1.5`} aria-label={`Tài khoản: ${v.person?.name ?? v.name ?? v.email}`}>
        <span className="relative">
          <ViewerFace v={v} size={28} />
          {waiting && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-warn ring-2 ring-bg" aria-hidden />}
        </span>
        <span className="max-w-[9rem] truncate">{v.person?.name ?? v.name ?? 'Tài khoản'}</span>
      </Link>
    </span>
  );
}
