import { Box } from "@mui/material";
import { tokens } from "../theme";

/** The square "J" mark used in the header and next to Justino's answers. */
export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <Box
      aria-hidden="true"
      sx={{
        width: size,
        height: size,
        borderRadius: `${Math.round(size / 4)}px`,
        bgcolor: tokens.emerald,
        color: "#FFFFFF",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontWeight: 700,
        fontSize: Math.round(size / 2),
        flexShrink: 0,
      }}
    >
      J
    </Box>
  );
}

/** Pug face illustration for the welcome screen. Decorative. */
export function PugAvatar({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="20" fill={tokens.emeraldSoft} />
      <ellipse cx="10" cy="13" rx="4.5" ry="6.5" fill="#3B2F2A" />
      <ellipse cx="30" cy="13" rx="4.5" ry="6.5" fill="#3B2F2A" />
      <circle cx="20" cy="21" r="11" fill="#E9D3B4" />
      <ellipse cx="20" cy="26" rx="7" ry="5.5" fill="#3B2F2A" />
      <circle cx="15.5" cy="19" r="1.8" fill="#1B1B1B" />
      <circle cx="24.5" cy="19" r="1.8" fill="#1B1B1B" />
    </svg>
  );
}
