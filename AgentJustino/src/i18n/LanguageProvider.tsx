import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Lang } from "../../lib/language";
import { LanguageContext } from "./context";
import { initialLang, LANG_STORAGE_KEY } from "./initialLang";
import { UI_STRINGS } from "./strings";

export default function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(initialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = UI_STRINGS[lang].documentTitle;
    document.querySelector('meta[name="description"]')?.setAttribute("content", UI_STRINGS[lang].metaDescription);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Storage can be blocked; the choice then lasts for this visit only.
    }
  }, [lang]);

  const value = useMemo(() => ({ lang, setLang, t: UI_STRINGS[lang] }), [lang]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
