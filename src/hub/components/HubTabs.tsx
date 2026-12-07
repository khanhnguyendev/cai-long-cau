'use client';
import { useState } from 'react';
import { Segmented } from '@/platform/ui/ui';

type Tab = 'home' | 'members';

/** The hub window's header: wordmark left, Trang chủ / Thành viên right. Both tabs always render; Thành viên shows an empty state without attendance. */
export function HubTabs({ home, members }: { home: React.ReactNode; members: React.ReactNode }) {
  const [tab, setTab] = useState<Tab>('home');
  return (
    <>
      <header className="flex min-h-16 items-center justify-between gap-3 px-4 pt-2 sm:px-6">
        <p className="font-display text-xl">
          CLC<span className="sr-only"> · Cái Lồng Câu</span>
        </p>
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
