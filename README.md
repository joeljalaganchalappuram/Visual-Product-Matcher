# Visual Product Matcher

A lightweight, client‑only demo that computes image embeddings in the browser (TF.js MobileNet) and returns visually similar products with filtering, scores, and metadata.

## Core Features
- **Image upload or URL**: Choose a file or paste an image URL.
- **Display uploaded image**: Preview shown in the left panel.
- **Visually similar results**: Cosine similarity over MobileNet embeddings.
- **Filtering**: Category, minimum score, and Top‑N controls.
- **Metadata**: Name, category shown for each result.
- **Responsive + error handling**: TailwindCSS layout and user feedback.
- **Free hosting**: Ready for Netlify static hosting.

## Project Structure
- **`web/index.html`**: UI scaffold with Tailwind, TF.js, MobileNet.
- **`web/app.js`**: Client logic (embedding, search, filters, UI wiring).
- **`web/sample-index.json`**: Small gallery (public image URLs) for the demo.
- **`netlify.toml`**: Netlify config to publish the `web/` folder.

## Short Approach Summary
- **Embeddings**: Use TF.js MobileNet `infer(..., { embedding: true })` to compute a vector per image.
- **Index**: Build vectors for a small gallery defined in `web/sample-index.json` on first load.
- **Similarity**: Cosine similarity between the query vector and gallery vectors.
- **Filtering**: Apply category + score threshold + Top‑N after scoring.
- **Client‑only**: No backend; works entirely in the browser.

## Run Locally
1. Ensure you have Python 3 installed.
2. Start a static server from the project root:

```bash
python3 -m http.server --directory web 5173
```

3. Open the app at:

```
http://localhost:5173/
```

Note: Opening `index.html` directly from the filesystem may fail due to CORS when fetching `sample-index.json` or loading TF.js assets; use a local server as above.

## Deploy (Free Hosting on Netlify)
- Option A (drag‑and‑drop):
  - Build step not required. Drag the `web/` folder onto https://app.netlify.com/drop to deploy.
- Option B (CLI):
  - Install CLI: `npm i -g netlify-cli`
  - `netlify deploy --prod --dir=web`

`netlify.toml` already sets `publish = "web"`.

## Using Your Local Dataset
- This demo ships with a small gallery (`web/sample-index.json`). To use your dataset:
  - Ensure images have public URLs accessible by browsers (CORS‑enabled). If your images are local files, host them (e.g., Netlify Large Media, Cloud Storage, or an object store with public read).
  - Generate a JSON index with fields: `id`, `name`, `category`, `url`.
  - Replace `web/sample-index.json` or load multiple JSONs and merge.
- For larger datasets, precompute embeddings offline and ship them as a binary/JSON file to avoid client‑side compute time. If you want, I can add a small index‑builder script next.

## Notes & Limits
- MobileNet is fast and small but not fashion‑specialized; accuracy is for demo purposes.
- First load downloads TF.js + model; subsequent loads are faster due to caching.
- Embedding a big gallery in browser can be slow; consider precomputing or batching.
