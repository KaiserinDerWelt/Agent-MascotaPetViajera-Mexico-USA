import { ToggleButton, ToggleButtonGroup } from "@mui/material";
import { isLang } from "../../lib/language";
import { useLanguage } from "./useLanguage";

/** ES | EN switch. Drop it anywhere (e.g. the app header); it needs LanguageProvider above it. */
export default function LanguageToggle() {
  const { lang, setLang, t } = useLanguage();

  return (
    <ToggleButtonGroup
      size="small"
      exclusive
      value={lang}
      aria-label={t.languageSwitchLabel}
      onChange={(_, value: unknown) => {
        if (isLang(value)) setLang(value);
      }}
    >
      <ToggleButton value="es" lang="es" aria-label="Español">
        ES
      </ToggleButton>
      <ToggleButton value="en" lang="en" aria-label="English">
        EN
      </ToggleButton>
    </ToggleButtonGroup>
  );
}
