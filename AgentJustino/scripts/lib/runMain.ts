// Runs a script's main() and makes sure it never ends silently:
// - a thrown error is printed (Supabase errors are plain objects, so their fields are printed too);
// - if Node's event loop empties while main() is still pending (a promise that can never settle,
//   e.g. a stuck native module), it says so and exits with code 3 instead of 0.

export function describeError(error: unknown): string {
  if (error instanceof Error) {
    const cause = error.cause ? `\n  causa: ${describeError(error.cause)}` : "";
    return `${error.message}${cause}`;
  }
  if (error && typeof error === "object") {
    const { message, details, hint, code } = error as Record<string, unknown>;
    const parts = [message, details, hint, code ? `código ${String(code)}` : undefined].filter(Boolean);
    return parts.length ? parts.map(String).join(" · ") : JSON.stringify(error);
  }
  return String(error);
}

export function runMain(name: string, main: () => Promise<void>): void {
  let settled = false;

  process.on("beforeExit", () => {
    if (settled) return;
    settled = true;
    console.error(`\n✖ ${name} terminó antes de acabar: una operación quedó pendiente sin respuesta.`);
    process.exitCode = 3;
  });

  main().then(
    () => {
      settled = true;
    },
    (error: unknown) => {
      settled = true;
      console.error(`\n✖ ${name} falló: ${describeError(error)}`);
      if (process.env.DEBUG && error instanceof Error) console.error(error.stack);
      process.exitCode = 1;
    },
  );
}
