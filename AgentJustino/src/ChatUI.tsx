import { useEffect, useRef, useState, type ReactElement } from "react";
import { Box } from "@mui/material";
import { answerQueryWithMetadata } from "../lib/chat";
import type { HistoryTurn } from "../lib/scope";
import { useLanguage } from "./i18n/useLanguage";
import ChatMessage, { type Message } from "./components/ChatMessage";
import Composer from "./components/Composer";
import TypingIndicator from "./components/TypingIndicator";
import WelcomeHero from "./components/WelcomeHero";

/** Last turns of the conversation, so Justino understands follow-up questions. */
function toHistory(messages: Message[]): HistoryTurn[] {
  return messages
    .filter((msg) => msg.source !== "error")
    .slice(-6)
    .map((msg): HistoryTurn => (msg.user ? { role: "user", content: msg.user } : { role: "assistant", content: msg.agent ?? "" }));
}

function ChatUI(): ReactElement {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const { lang, t } = useLanguage();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length === 0) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    endRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "end" });
  }, [messages, loading]);

  const handleSend = async (text: string) => {
    if (!text.trim() || loading) return;

    const userMessage = text.trim();
    const history = toHistory(messages);
    setMessages((prev) => [...prev, { user: userMessage }]);
    setLoading(true);

    try {
      const result = await answerQueryWithMetadata(userMessage, history, { lang });
      setMessages((prev) => [
        ...prev,
        { agent: result.answer, source: result.source, outOfScope: result.scope.kind === "out_of_scope" },
      ]);
    } catch (error) {
      const message = error instanceof Error ? error.message : t.genericError;
      setMessages((prev) => [...prev, { agent: message, source: "error" }]);
    } finally {
      setLoading(false);
    }
  };

  const isEmpty = messages.length === 0;

  return (
    <>
      <Box
        component="main"
        sx={{
          flex: 1,
          width: "100%",
          maxWidth: 760,
          mx: "auto",
          px: { xs: 2, sm: 3 },
          pt: { xs: 4, sm: isEmpty ? 8 : 4 },
          pb: 2,
          boxSizing: "border-box",
        }}
      >
        {isEmpty ? (
          <WelcomeHero onPick={(question) => void handleSend(question)} disabled={loading} />
        ) : (
          <Box
            component="section"
            aria-label={t.conversationLabel}
            aria-live="polite"
            sx={{ display: "flex", flexDirection: "column", gap: 3 }}
          >
            {messages.map((msg, i) => (
              <ChatMessage key={i} msg={msg} />
            ))}
            {loading && <TypingIndicator />}
            <div ref={endRef} />
          </Box>
        )}
      </Box>

      <Box sx={{ position: "sticky", bottom: 0, bgcolor: "rgba(255,255,255,0.94)", backdropFilter: "blur(6px)" }}>
        <Composer onSend={(text) => void handleSend(text)} disabled={loading} />
      </Box>
    </>
  );
}

export default ChatUI;
