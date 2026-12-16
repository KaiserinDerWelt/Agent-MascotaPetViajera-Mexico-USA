import { useState } from "react";
import { Box, Button, Typography } from "@mui/material";
import type { AnswerSource } from "../../lib/chat";
import { BrandMark } from "./BrandMark";
import { tokens } from "../theme";
import { useLanguage } from "../i18n/useLanguage";
import type { UiStrings } from "../i18n/strings";

export interface Message {
  user?: string;
  agent?: string;
  source?: AnswerSource;
  outOfScope?: boolean;
}

type BadgeStyle = { bg: string; fg: string; dot: string };
type Badge = BadgeStyle & { text: string };

const SOURCE_BADGE_STYLES: Record<AnswerSource, BadgeStyle> = {
  model: { bg: tokens.emeraldSoft, fg: tokens.emeraldDark, dot: tokens.emerald },
  evidence: { bg: tokens.amberSoft, fg: tokens.amberInk, dot: "#D97706" },
  guardrail: { bg: tokens.surfaceMuted, fg: tokens.slate, dot: tokens.slateMuted },
  error: { bg: tokens.redSoft, fg: tokens.redInk, dot: tokens.redInk },
};

const OUT_OF_SCOPE_STYLE: BadgeStyle = { bg: tokens.surfaceMuted, fg: tokens.slate, dot: tokens.slateMuted };

/** Badge text comes from src/i18n/strings.ts; guardrail replies (greetings) have none. */
function badgeFor(msg: Message, t: UiStrings): Badge | null {
  if (msg.outOfScope) return { text: t.outOfScope, ...OUT_OF_SCOPE_STYLE };
  if (!msg.source) return null;
  const text = t.sourceLabels[msg.source];
  return text ? { text, ...SOURCE_BADGE_STYLES[msg.source] } : null;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const { t } = useLanguage();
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
      sx={{ minWidth: 0, px: 1, py: 0.25, fontSize: 12, color: tokens.slate, borderRadius: 1 }}
    >
      <span aria-live="polite">{copied ? t.copied : t.copy}</span>
    </Button>
  );
}

export default function ChatMessage({ msg }: { msg: Message }) {
  const { t } = useLanguage();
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
          {t.you}
        </Typography>
        <Typography sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{msg.user}</Typography>
      </Box>
    );
  }

  const text = msg.agent ?? "";
  const badge = badgeFor(msg, t);

  return (
    <Box sx={{ display: "flex", gap: 1.5, alignItems: "flex-start" }}>
      <BrandMark size={28} />
      <Box sx={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0, flex: 1 }}>
        <Typography component="h2" sx={{ position: "absolute", left: -9999 }}>
          {t.justino}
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
