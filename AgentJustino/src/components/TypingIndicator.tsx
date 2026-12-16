import { Box, Typography, keyframes } from "@mui/material";
import { BrandMark } from "./BrandMark";
import { tokens } from "../theme";
import { useLanguage } from "../i18n/useLanguage";

const bounce = keyframes`
  0%, 80%, 100% { opacity: 0.3; transform: translateY(0); }
  40% { opacity: 1; transform: translateY(-3px); }
`;

export default function TypingIndicator() {
  const { t } = useLanguage();
  return (
    <Box role="status" sx={{ display: "flex", gap: 1.5, alignItems: "center" }}>
      <BrandMark size={28} />
      <Box sx={{ display: "flex", gap: 0.5 }} aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <Box
            key={i}
            sx={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              bgcolor: tokens.emerald,
              animation: `${bounce} 1.2s ${i * 0.15}s infinite ease-in-out`,
            }}
          />
        ))}
      </Box>
      <Typography sx={{ fontSize: 14, color: tokens.slate }}>{t.thinking}</Typography>
    </Box>
  );
}
