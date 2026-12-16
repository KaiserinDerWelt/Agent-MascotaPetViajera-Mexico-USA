// Server-side embeddings without an Ollama host: runs all-MiniLM-L6-v2 in-process with
// Transformers.js (ONNX Runtime). Used by the /ollama/api/embed proxy (Vercel function and
// Vite dev server) and by the Node scripts. Never imported by the browser bundle.
//
// all-MiniLM-L6-v2 is the same model as Ollama's all-minilm:22m (384 dims, mean pooling,
// L2-normalized). Run `npm run reembed -- --yes` once after switching, so the stored vectors
// come from this exact pipeline.
import type { FeatureExtractionPipeline } from "@huggingface/transformers";

export const LOCAL_EMBED_MODEL = "Xenova/all-MiniLM-L6-v2";
/** Pinned Hugging Face commit, so a change upstream can't silently change the vectors. */
export const LOCAL_EMBED_REVISION = "751bff37182d3f1213fa05d7196b954e230abad9";

type Dtype = "fp32" | "fp16" | "q8";

function readDtype(): Dtype {
  const value = (process.env.EMBED_DTYPE ?? "").trim();
  return value === "fp16" || value === "q8" ? value : "fp32";
}

let extractor: Promise<FeatureExtractionPipeline> | undefined;

async function loadExtractor(): Promise<FeatureExtractionPipeline> {
  const { pipeline, env } = await import("@huggingface/transformers");
  // On Vercel only /tmp is writable. The model (~90 MB) is downloaded once per cold start.
  const cacheDir = process.env.EMBED_CACHE_DIR?.trim() || (process.env.VERCEL ? "/tmp/transformers-cache" : "");
  if (cacheDir) env.cacheDir = cacheDir;
  // Pin every file (config, tokenizer, weights) to one commit. The pipeline's `revision` option
  // only applies to some of them in Transformers.js 4.3, so pin it in the download URL instead.
  env.remotePathTemplate = `{model}/resolve/${LOCAL_EMBED_REVISION}/`;

  return pipeline("feature-extraction", LOCAL_EMBED_MODEL, { dtype: readDtype() });
}

/** One 384-dim, L2-normalized vector per input. The model is loaded on first use and reused. */
export async function localEmbed(texts: string[]): Promise<number[][]> {
  if (!texts.length) return [];

  extractor ??= loadExtractor().catch((error: unknown) => {
    extractor = undefined; // retry the download on the next request
    throw error;
  });

  const output = await (await extractor)(texts, { pooling: "mean", normalize: true });
  return output.tolist() as number[][];
}
