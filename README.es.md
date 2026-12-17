# Justino · Asistente para viajar con perros México ↔ USA

[English](README.md) · [Deutsch](README.de.md) · **Español**

<p align="center">
  <img src="MascotaPet.JPG" alt="Justino, el pug mascota del proyecto" width="400"/>
</p>

<p align="center">
  <a href="https://agent-mascota-pet-viajera-mexico-us.vercel.app/?lang=es"><b>Probar a Justino</b></a>
  ·
  <a href="CURRENT.md">Documentación técnica (inglés)</a>
</p>

Justino es un asistente de chat que explica los requisitos para **viajar con perros entre México y Estados Unidos**, en ambos sentidos. Sus respuestas se basan solo en documentos oficiales del **SENASICA** (Servicio Nacional de Sanidad, Inocuidad y Calidad Agroalimentaria).

El proyecto se desarrolló en el programa **META · Gen 1, DEV.F - CPFIA** del Gobierno de México.

<p align="center">
  <img src="docs/images/app-es-mobile.png" alt="Justino en español, vista móvil" width="320"/>
</p>

## El problema

- El SENASICA publica los requisitos en su sitio web, en parte como imágenes que los buscadores no indexan, o los envía por correo electrónico en PDF.
- El lenguaje es técnico y difícil de entender sin conocimientos aduanales o veterinarios.
- Los documentos faltantes o vencidos suelen descubrirse en la frontera o el aeropuerto.
- Hay gestores que cobran por información que es gratuita.

## Qué hace Justino

- Responde preguntas sobre viajar con perros entre México y Estados Unidos, en español o inglés. Contesta en el idioma de la pregunta; el selector ES | EN del encabezado decide cuando la pregunta es muy corta para saberlo.
- Usa solo los documentos del SENASICA cargados y no inventa costos, plazos ni teléfonos.
- No responde preguntas fuera de su alcance, como otros animales u otros países.
- Tiene límites de seguridad: no cambia sus reglas aunque se lo pidan, no ayuda a esconder perros ni a falsificar documentos, no da dosis de medicamentos y no muestra respuestas con cifras, costos o contactos que no estén en los documentos.
- Recuerda confirmar los requisitos con el SENASICA antes de viajar.

## Cómo funciona

Justino usa generación aumentada por recuperación (RAG):

1. Los documentos del SENASICA se dividen en fragmentos cortos y se guardan en **Supabase** (Postgres con pgvector), cada uno con su *embedding*.
2. La pregunta se convierte en un *embedding* con `all-MiniLM-L6-v2`, que corre dentro de la función de servidor de la app (Transformers.js).
3. Una búsqueda híbrida (similitud vectorial más búsqueda de texto completo) encuentra los fragmentos más relevantes. Las preguntas en español buscan en los documentos originales; las preguntas en inglés buscan en sus traducciones al inglés (`npm run translate-docs`) o, si no hay traducciones guardadas, en los documentos en español con términos en español añadidos.
4. Un modelo de lenguaje abierto en **Ollama Cloud** (`glm-5.3-flash`, con `gpt-oss:20b` como respaldo) redacta la respuesta solo con esos fragmentos. Si ningún modelo está disponible, Justino cita los fragmentos relevantes.

**Tecnologías:** React 19, TypeScript, Vite, Material UI, Transformers.js, Ollama Cloud, Supabase (pgvector), Vercel.

## Ejecutarlo localmente

Requisitos: **Node.js 22.18 o más reciente** (se recomienda 24; `nvm install && nvm use` lee `.nvmrc`), un proyecto de Supabase con los documentos y una clave de API de Ollama Cloud con créditos. No hace falta instalar Ollama.

```bash
cd AgentJustino
cp .env.example .env   # llena SUPABASE_URL, SUPABASE_ANON_KEY y OLLAMA_API_KEY
npm install
npm run smoke          # revisa que los modelos de embeddings y de respuesta funcionen
npm run dev            # http://localhost:5173/
```

Comandos útiles:

| Comando | Para qué sirve |
|---|---|
| `npm test` | Pruebas unitarias (sin red) |
| `npm run lint` / `npm run typecheck` | Revisión con ESLint y TypeScript |
| `npm run build` | Compilación de producción en `dist/` |
| `npm run eval:retrieval` | Mide la calidad de la búsqueda con un conjunto fijo de preguntas |
| `npm run translate-docs` | Traduce al inglés los fragmentos del SENASICA y los guarda con sus *embeddings* |

`/api/health` indica si falta alguna configuración, tanto en local como en producción. La CI ejecuta lint, typecheck, pruebas y compilación en cada pull request.

## Despliegue

La app corre en **Vercel** con `AgentJustino` como directorio raíz. Agrega las variables de `.env.example` en Settings → Environment Variables y vuelve a desplegar. La lista de verificación para publicar, la configuración de la base de datos y todas las opciones están en [CURRENT.md](CURRENT.md).

## Documentación

- [CURRENT.md](CURRENT.md): arquitectura, configuración, scripts, despliegue y limitaciones conocidas (en inglés).
- [docs/supabase-migrations.md](docs/supabase-migrations.md): migraciones de la base de datos (en inglés).
- [docs/](docs/): notas de diseño de cambios anteriores (en inglés).

## Próximos pasos

- Más países para los que el SENASICA emite certificados de importación y exportación de mascotas.
- Gatos y otras mascotas.

## Aviso

Justino ofrece orientación general. Los requisitos pueden cambiar: confírmalos siempre con el [SENASICA](https://www.gob.mx/senasica) antes de viajar.
