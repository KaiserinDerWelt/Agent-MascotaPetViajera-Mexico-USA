import { useState } from "react";
import { Box, Button, Typography } from "@mui/material";
import type { AnswerSource } from "../../lib/chat";
import { BrandMark } from "./BrandMark";
import { tokens } from "../theme";

export interface Message {
  user?: string;
  agent?: string;
  source?: AnswerSource;
  outOfScope?: boolean;
}

type Badge = { text: string; bg: string; fg: string; dot: string };

const SOURCE_BADGES: Record<AnswerSource, Badge | null> = {
  model: { text: "Respuesta generada con modelo", bg: tokens.emeraldSoft, fg: tokens.emeraldDark, dot: tokens.emerald },
  evidence: {
    text: "Respuesta basada en evidencia (modelo no disponible)",
    bg: tokens.amberSoft,
    fg: tokens.amberInk,
    dot: "#D97706",
  },
  guardrail: null,
  error: { text: "Servicio no disponible", bg: tokens.redSoft, fg: tokens.redInk, dot: tokens.redInk },
};

const OUT_OF_SCOPE_BADGE: Badge = {
  text: "Fuera del alcance de Justino",
  bg: tokens.surfaceMuted,
  fg: tokens.slate,
  dot: tokens.slateMuted,
};

function badgeFor(msg: Message): Badge | null {
  if (msg.outOfScope) return OUT_OF_SCOPE_BADGE;
  return msg.source ? SOURCE_BADGES[msg.source] : null;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  if (!navigator.clipboard) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked by the browser; nothing to do.
    }
  };

  return (
    <Button
      size="small"
      onClick={() => void copy()}
      sx={{ minWidth: 0, px: 1, py: 0.25, fontSize: 12, color: tokens.slate, borderRadius: 1.5 }}
    >
      <span aria-live="polite">{copied ? "Copiado" : "Copiar"}</span>
    </Button>
  );
}

export default function ChatMessage({ msg }: { msg: Message }) {
  if (msg.user !== undefined) {
    return (
      <Box
        sx={{
          alignSelf: "flex-end",
          maxWidth: { xs: "88%", sm: "75%" },
          bgcolor: tokens.surfaceMuted,
          borderRadius: "18px",
          px: 2,
          py: 1.25,
        }}
      >
        <Typography component="h2" sx={{ position: "absolute", left: -9999 }}>
          Tú
        </Typography>
        <Typography sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{msg.user}</Typography>
      </Box>
    );
  }

  const text = msg.agent ?? "";
  const badge = badgeFor(msg);

  return (
    <Box sx={{ display: "flex", gap: 1.5, alignItems: "flex-start" }}>
      <BrandMark size={28} />
      <Box sx={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0, flex: 1 }}>
        <Typography component="h2" sx={{ position: "absolute", left: -9999 }}>
          Justino
        </Typography>
        <Typography sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{text}</Typography>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
          {badge && (
            <Box
              component="span"
              sx={{
                display: "inline-flex",
                alignItems: "center",
                gap: 0.75,
                px: 1.25,
                py: 0.375,
                borderRadius: 999,
                bgcolor: badge.bg,
                color: badge.fg,
                fontSize: 12,
                fontWeight: 500,
              }}
            >
              <Box component="span" aria-hidden="true" sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: badge.dot }} />
              {badge.text}
            </Box>
          )}
          {msg.source !== "error" && text && <CopyButton text={text} />}
        </Box>
      </Box>
    </Box>
  );
}
