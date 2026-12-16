import { Box, ButtonBase, Typography } from "@mui/material";
import { PugAvatar } from "./BrandMark";
import { tokens } from "../theme";
import { useLanguage } from "../i18n/useLanguage";


interface WelcomeHeroProps {
  onPick: (question: string) => void;
  disabled?: boolean;
}

export default function WelcomeHero({ onPick, disabled }: WelcomeHeroProps) {
  const { t } = useLanguage();

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 1.5 }}>
        <PugAvatar />
        <Typography variant="h1" sx={{ fontSize: { xs: "1.75rem", sm: "2.25rem" } }}>
          {t.welcomeTitle}
        </Typography>
        <Typography sx={{ fontSize: 16, color: tokens.slate, maxWidth: 520 }}>
          {t.welcomeBody}
        </Typography>
      </Box>

      <Box
        component="ul"
        aria-label={t.starterPromptsLabel}
        sx={{
          listStyle: "none",
          m: 0,
          p: 0,
          display: "grid",
          gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" },
          gap: 1.5,
        }}
      >
        {t.starterPrompts.map((prompt) => (
          <li key={prompt.title}>
            <ButtonBase
              onClick={() => onPick(prompt.question)}
              disabled={disabled}
              sx={{
                width: "100%",
                height: "100%",
                p: 2,
                borderRadius: 1,
                border: `1px solid ${tokens.border}`,
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                gap: 0.5,
                textAlign: "left",
                transition: "border-color 120ms, box-shadow 120ms",
                "&:hover": { borderColor: "#CBD5E1", boxShadow: "0 2px 8px rgba(15,23,42,0.06)" },
                "&.Mui-focusVisible": { outline: `2px solid ${tokens.emerald}`, outlineOffset: 2 },
              }}
            >
              <Typography component="span" sx={{ fontSize: 14, fontWeight: 600 }}>
                {prompt.title}
              </Typography>
              <Typography component="span" sx={{ fontSize: 13, color: tokens.slate }}>
                {prompt.hint}
              </Typography>
            </ButtonBase>
          </li>
        ))}
      </Box>
    </Box>
  );
}
