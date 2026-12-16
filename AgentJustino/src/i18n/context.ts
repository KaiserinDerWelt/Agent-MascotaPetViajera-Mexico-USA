import { createContext } from "react";
import { DEFAULT_LANG, type Lang } from "../../lib/language";
import { UI_STRINGS, type UiStrings } from "./strings";

export interface LanguageContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: UiStrings;
}

export const LanguageContext = createContext<LanguageContextValue>({
  lang: DEFAULT_LANG,
  setLang: () => {},
  t: UI_STRINGS[DEFAULT_LANG],
});
