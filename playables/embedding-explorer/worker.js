// Web Worker running Xenova/all-MiniLM-L6-v2 completely in the browser via Transformers.js
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1/dist/transformers.min.js';

env.allowLocalModels = false;
// Cache API (self.caches) is unavailable on non-secure origins (e.g. 0.0.0.0 / LAN IP) or some private contexts.
env.useBrowserCache = typeof self.caches !== 'undefined';
// Static hosts (GitHub Pages) don't send COOP/COEP headers for SharedArrayBuffer,
// so single-threaded WASM ensures reliable execution without isolation errors.
if (env.backends?.onnx?.wasm) {
    env.backends.onnx.wasm.numThreads = 1;
}

let extractor = null;
const MODEL_ID = 'Xenova/all-MiniLM-L6-v2';

async function loadModel() {
    if (extractor) return extractor;

    const options = {
        dtype: 'q8',
        progress_callback: (info) => {
            if (info?.status === 'progress' && typeof info.progress === 'number') {
                self.postMessage({
                    type: 'progress',
                    progress: Math.round(info.progress),
                    file: info.file || ''
                });
            } else if (info?.status === 'initiate') {
                self.postMessage({
                    type: 'status',
                    text: `Downloading ${info.file || MODEL_ID}...`
                });
            }
        }
    };

    try {
        extractor = await pipeline('feature-extraction', MODEL_ID, options);
    } catch (err) {
        if (env.useBrowserCache && /cache/i.test(err?.message || '')) {
            env.useBrowserCache = false;
            self.postMessage({ type: 'status', text: 'Browser cache unavailable; retrying without cache...' });
            extractor = await pipeline('feature-extraction', MODEL_ID, options);
        } else {
            throw err;
        }
    }

    return extractor;
}

self.addEventListener('message', async (event) => {
    const { type, id, texts } = event.data || {};

    try {
        if (type === 'load') {
            self.postMessage({ type: 'status', text: 'Initializing quantized model...' });
            await loadModel();
            self.postMessage({ type: 'ready' });
            return;
        }

        if (type === 'embed' && Array.isArray(texts)) {
            const model = await loadModel();
            const output = await model(texts, { pooling: 'mean', normalize: true });
            const dims = output.dims[output.dims.length - 1];
            const vectors = [];

            for (let i = 0; i < texts.length; i++) {
                const start = i * dims;
                const slice = output.data.slice(start, start + dims);
                vectors.push(Array.from(slice));
            }

            self.postMessage({ type: 'embedded', id, vectors, dims });
        }
    } catch (error) {
        self.postMessage({
            type: 'error',
            id,
            message: error?.message || 'Failed to load or run the embedding model.'
        });
    }
});
