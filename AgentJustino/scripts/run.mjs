// Starts a TypeScript script from scripts/ and reports how it ended.
// Usage (from package.json): node scripts/run.mjs <scriptName> [args...]
//
// Plain JavaScript on purpose: it runs on any Node version, so an old Node, a missing .env or a
// native crash (for example in the embedding model's runtime) prints a clear message instead of
// returning to the prompt with nothing on screen.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Node runs .ts files without flags from 22.18 (type stripping on by default). */
export const MIN_NODE = [22, 18];

export function nodeVersionProblem(version = process.versions.node) {
  const [major, minor] = version.split(".").map((part) => Number.parseInt(part, 10));
  if (major > MIN_NODE[0] || (major === MIN_NODE[0] && minor >= MIN_NODE[1])) return null;
  return (
    `✖ Tienes Node ${version}; estos scripts necesitan Node ${MIN_NODE.join(".")} o más nuevo (recomendado: 24).\n` +
    "  Con nvm: nvm install 24 && nvm use 24   ·   o descárgalo en https://nodejs.org"
  );
}

function main() {
  const versionProblem = nodeVersionProblem();
  if (versionProblem) {
    console.error(versionProblem);
    process.exit(1);
  }

  const [name, ...args] = process.argv.slice(2);
  if (!name) {
    console.error("Uso: node scripts/run.mjs <script> [argumentos]");
    process.exit(1);
  }

  const envArgs = [];
  if (existsSync(".env")) {
    envArgs.push("--env-file=.env");
  } else {
    console.warn(`⚠️  No hay archivo .env en ${process.cwd()}. Se usan solo las variables de entorno de la terminal.`);
  }

  const script = fileURLToPath(new URL(`./${name}.ts`, import.meta.url));
  if (!existsSync(script)) {
    console.error(`✖ No existe scripts/${name}.ts`);
    process.exit(1);
  }

  const child = spawn(process.execPath, [...envArgs, script, ...args], { stdio: "inherit" });

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => child.kill(signal));
  }

  child.on("error", (error) => {
    console.error(`✖ No se pudo iniciar scripts/${name}.ts: ${error.message}`);
    process.exit(1);
  });

  child.on("exit", (code, signal) => {
    if (signal) {
      console.error(
        `\n✖ scripts/${name}.ts se detuvo por la señal ${signal}` +
          (signal === "SIGINT" ? "." : " (falla nativa, por ejemplo del modelo de embeddings). Prueba con EMBED_BACKEND=ollama o con otra versión de Node."),
      );
      process.exit(1);
    }
    if (code) console.error(`\n✖ scripts/${name}.ts terminó con código ${code}.`);
    process.exit(code ?? 1);
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
