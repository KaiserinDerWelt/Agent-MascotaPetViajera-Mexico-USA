import { useContext } from "react";
import { LanguageContext, type LanguageContextValue } from "./context";

/** Current language, its UI strings (t) and a setter. */
export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
