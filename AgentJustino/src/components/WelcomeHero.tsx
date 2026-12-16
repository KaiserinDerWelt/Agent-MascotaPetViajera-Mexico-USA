import { Box, ButtonBase, Typography } from "@mui/material";
import { PugAvatar } from "./BrandMark";
import { tokens } from "../theme";

interface StarterPrompt {
  title: string;
  hint: string;
  question: string;
}

const STARTER_PROMPTS: StarterPrompt[] = [
  {
    title: "Entrar a México",
    hint: "¿Qué revisan en la frontera o el aeropuerto?",
    question: "¿Qué revisa SENASICA cuando entro a México con mi perro?",
  },
  {
    title: "Salir hacia EE. UU.",
    hint: "Documentos antes de viajar desde México",
    question: "¿Qué necesito para viajar con mi perro de México a Estados Unidos?",
  },
  {
    title: "Vacunas y salud",
    hint: "Antirrábica, desparasitación y revisión",
    question: "¿Mi perro necesita vacuna antirrábica para viajar?",
  },
  {
    title: "Alimento y accesorios",
    hint: "¿Qué puedo llevar en el equipaje?",
    question: "¿Puedo llevar alimento para mi perro en el equipaje?",
  },
];

interface WelcomeHeroProps {
  onPick: (question: string) => void;
  disabled?: boolean;
}

export default function WelcomeHero({ onPick, disabled }: WelcomeHeroProps) {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 1.5 }}>
        <PugAvatar />
        <Typography variant="h1" sx={{ fontSize: { xs: "1.75rem", sm: "2.25rem" } }}>
          ¿A dónde viajas con tu perro?
        </Typography>
        <Typography sx={{ fontSize: 16, color: tokens.slate, maxWidth: 520 }}>
          Soy Justino. Te explico los requisitos de SENASICA para viajar con perros entre México y Estados Unidos.
        </Typography>
      </Box>

      <Box
        component="ul"
        aria-label="Preguntas sugeridas"
        sx={{
          listStyle: "none",
          m: 0,
          p: 0,
          display: "grid",
          gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" },
          gap: 1.5,
        }}
      >
        {STARTER_PROMPTS.map((prompt) => (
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
