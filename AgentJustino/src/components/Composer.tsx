import { useState } from "react";
import { Box, IconButton, InputBase, Typography } from "@mui/material";
import { tokens } from "../theme";

interface ComposerProps {
  onSend: (text: string) => void;
  disabled?: boolean;
}

export default function Composer({ onSend, disabled }: ComposerProps) {
  const [value, setValue] = useState("");
  const canSend = value.trim().length > 0 && !disabled;

  const submit = () => {
    if (!canSend) return;
    onSend(value);
    setValue("");
  };

  return (
    <Box
      component="form"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      sx={{ width: "100%", maxWidth: 760, mx: "auto", px: { xs: 2, sm: 3 }, pb: 3, pt: 1, boxSizing: "border-box" }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "flex-end",
          gap: 1,
          border: `1px solid ${tokens.border}`,
          borderRadius: "16px",
          pl: 2.25,
          pr: 1,
          py: 1,
          bgcolor: "#FFFFFF",
          boxShadow: "0 4px 16px rgba(15,23,42,0.06)",
          transition: "border-color 120ms, box-shadow 120ms",
          "&:focus-within": { borderColor: tokens.emerald, boxShadow: `0 0 0 3px ${tokens.emeraldSoft}` },
        }}
      >
        <InputBase
          multiline
          maxRows={6}
          fullWidth
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Pregúntale a Justino…"
          inputProps={{ "aria-label": "Tu pregunta para Justino" }}
          sx={{ fontSize: 15, py: 1.25 }}
        />
        <IconButton
          type="submit"
          aria-label="Enviar"
          disabled={!canSend}
          sx={{
            width: 44,
            height: 44,
            borderRadius: 1,
            bgcolor: tokens.emerald,
            color: "#FFFFFF",
            flexShrink: 0,
            "&:hover": { bgcolor: tokens.emeraldDark },
            "&.Mui-disabled": { bgcolor: tokens.border, color: "#FFFFFF" },
          }}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M9 15V3M4 8l5-5 5 5" />
          </svg>
        </IconButton>
      </Box>
      <Typography sx={{ mt: 1.25, textAlign: "center", fontSize: 12, color: tokens.slateMuted }}>
        Información orientativa. Confirma con SENASICA antes de viajar.
      </Typography>
    </Box>
  );
}
