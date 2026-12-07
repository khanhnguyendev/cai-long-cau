'use client';
import { useState } from 'react';
import { Segmented } from '@/platform/ui/ui';
import { Logo } from '@/hub/components/Logo';

type Tab = 'home' | 'members';

/** The hub window's header: logo left, Trang chủ / Thành viên right. Both tabs always render; Thành viên shows an empty state without attendance. */
export function HubTabs({ home, members }: { home: React.ReactNode; members: React.ReactNode }) {
  const [tab, setTab] = useState<Tab>('home');
  return (
    <>
      <header className="flex min-h-16 items-center justify-between gap-3 px-4 pt-2 sm:px-6">
        <Logo priority className="h-[4.5rem] sm:h-24" />
        <div className="w-52">
            <Segmented<Tab>
              label="Mục"
              value={tab}
              onChange={setTab}
              options={[
                { value: 'home', label: 'Trang chủ' },
                { value: 'members', label: 'Thành viên' },
              ]}
            />
        </div>
      </header>
      <div key={tab} className="tab-in flex flex-1 flex-col">
        {tab === 'home' ? home : members}
      </div>
    </>
  );
}
