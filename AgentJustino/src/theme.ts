import { createTheme } from "@mui/material/styles";

/**
 * "Concierge" design tokens: white canvas, slate neutrals, one emerald accent.
 * Components read these through the MUI theme (palette, shape, typography).
 */
export const tokens = {
  emerald: "#047857",
  emeraldDark: "#065F46",
  emeraldSoft: "#ECFDF5",
  ink: "#0F172A",
  slate: "#475569",
  slateMuted: "#64748B",
  border: "#E2E8F0",
  hairline: "#F1F5F9",
  surfaceMuted: "#F1F5F9",
  amberSoft: "#FFF7E6",
  amberInk: "#7A4B00",
  redSoft: "#FEF2F2",
  redInk: "#B91C1C",
} as const;

const fontFamily = '"Inter Variable", Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

const theme = createTheme({
  palette: {
    primary: { main: tokens.emerald, dark: tokens.emeraldDark, contrastText: "#FFFFFF" },
    secondary: { main: tokens.ink, contrastText: "#FFFFFF" },
    error: { main: tokens.redInk },
    text: { primary: tokens.ink, secondary: tokens.slate },
    divider: tokens.border,
    background: { default: "#FFFFFF", paper: "#FFFFFF" },
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily,
    h1: { fontSize: "2.25rem", fontWeight: 700, letterSpacing: "-0.025em", lineHeight: 1.2 },
    body1: { fontSize: "0.9375rem", lineHeight: 1.65 },
    body2: { fontSize: "0.875rem", lineHeight: 1.5 },
    caption: { fontSize: "0.75rem" },
    button: { textTransform: "none", fontWeight: 500, letterSpacing: 0 },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { borderRadius: 8 } },
    },
    MuiCssBaseline: {
      styleOverrides: {
        body: { WebkitFontSmoothing: "antialiased", MozOsxFontSmoothing: "grayscale" },
        "::selection": { background: tokens.emeraldSoft },
      },
    },
  },
});

export default theme;
