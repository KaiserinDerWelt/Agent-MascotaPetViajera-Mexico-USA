import type { ReactNode } from "react";
import { Box, Button, Link, Typography } from "@mui/material";
import { BrandMark } from "./BrandMark";
import { tokens } from "../theme";
import LanguageToggle from "../i18n/LanguageToggle";
import { useLanguage } from "../i18n/useLanguage";

interface AppHeaderProps {
  onNewChat: () => void;
  /** Extra controls shown on the right, e.g. the dev-only PDF uploader. */
  actions?: ReactNode;
}

export default function AppHeader({ onNewChat, actions }: AppHeaderProps) {
  const { t } = useLanguage();

  return (
    <Box
      component="header"
      sx={{
        minHeight: 64,
        px: { xs: 2, sm: 4 },
        py: 1,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 1.5,
        borderBottom: `1px solid ${tokens.hairline}`,
        position: "sticky",
        top: 0,
        zIndex: 10,
        bgcolor: "rgba(255,255,255,0.92)",
        backdropFilter: "saturate(180%) blur(8px)",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
        <BrandMark />
        <Typography component="span" sx={{ fontWeight: 600, fontSize: 16, letterSpacing: "-0.01em" }}>
          Justino
        </Typography>
        <Typography
          component="span"
          sx={{
            display: { xs: "none", sm: "inline-flex" },
            fontSize: 12,
            color: tokens.slate,
            px: 1,
            py: 0.25,
            border: `1px solid ${tokens.border}`,
            borderRadius: 999,
          }}
        >
          {t.headerBadge}
        </Typography>
      </Box>

      <Box component="nav" aria-label={t.navLabel} sx={{ display: "flex", alignItems: "center", gap: { xs: 1.5, sm: 3 } }}>
        {actions && <Box sx={{ display: { xs: "none", sm: "block" } }}>{actions}</Box>}
        <Link
          href="https://www.gob.mx/senasica"
          target="_blank"
          rel="noopener noreferrer"
          underline="hover"
          sx={{ fontSize: 14, color: tokens.slate, display: { xs: "none", sm: "inline" } }}
        >
          {t.senasicaSite}
        </Link>
        <LanguageToggle />
        <Button variant="contained" color="secondary" onClick={onNewChat} sx={{ height: 36, px: 1.75 }}>
          {t.newChat}
        </Button>
      </Box>
    </Box>
  );
}
