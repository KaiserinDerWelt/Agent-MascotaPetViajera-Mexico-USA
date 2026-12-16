import { useState } from "react";
import { Box } from "@mui/material";
import AppHeader from "./components/AppHeader";
import PDFUploader from "./PDFUploader";
import ChatUI from "./ChatUI";

// The uploader needs the admin token, so it is only shown locally (npm run dev)
// unless VITE_ENABLE_PDF_UPLOAD=true is set explicitly.
const showUploader = import.meta.env.DEV || import.meta.env.VITE_ENABLE_PDF_UPLOAD === "true";

function MainPage() {
  // Changing the key remounts the chat, which clears the conversation.
  const [chatKey, setChatKey] = useState(0);

  return (
    <Box sx={{ minHeight: "100dvh", display: "flex", flexDirection: "column", bgcolor: "background.default" }}>
      <AppHeader onNewChat={() => setChatKey((k) => k + 1)} actions={showUploader ? <PDFUploader /> : undefined} />
      <ChatUI key={chatKey} />
    </Box>
  );
}

export default MainPage;
