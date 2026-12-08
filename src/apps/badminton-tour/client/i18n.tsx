'use client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { isMessageKey, translate, type Lang, type MessageKey } from '../i18n/messages';

const KEY = 'bt-lang';
const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: 'vi', setLang: () => {} });

/** Language of the badminton screens: ?lang=en|vi, then the saved choice, else Vietnamese. */
export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('vi');
  useEffect(() => {
    const q = new URLSearchParams(location.search).get('lang');
    const saved = q === 'en' || q === 'vi' ? q : localStorage.getItem(KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the saved choice after hydration
    if (saved === 'en' || saved === 'vi') setLangState(saved);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = useCallback((l: Lang) => {
    localStorage.setItem(KEY, l);
    setLangState(l);
  }, []);
  return <Ctx.Provider value={{ lang, setLang }}>{children}</Ctx.Provider>;
}

export function useLang() {
  return useContext(Ctx);
}

export function useT() {
  const { lang } = useContext(Ctx);
  return useCallback((key: MessageKey, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
}

/** Error code from the engine/API → message; anything else is shown as is. */
export function useErr() {
  const t = useT();
  return useCallback((e: unknown) => {
    const s = e instanceof Error ? e.message : String(e ?? '');
    const k = `err.${s}`;
    return isMessageKey(k) ? t(k) : s || t('err.network');
  }, [t]);
}

export function LangToggle({ className }: { className?: string }) {
  const { lang, setLang } = useLang();
  const t = useT();
  return (
    <button type="button" className={className ?? 'rounded-full px-3 py-1 text-sm text-muted hover:bg-surface-2'} onClick={() => setLang(lang === 'vi' ? 'en' : 'vi')}>
      {t('lang.switch')}
    </button>
  );
}
