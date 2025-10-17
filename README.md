# Visual Product Matcher

Production‑ready visual similarity search for fashion products.

- **Live site**: https://visual-prouct-matcher.netlify.app/
- **Backend**: FastAPI + CLIP on AWS http://visual-product-matcher-env.eba-2mfu4xpm.eu-north-1.elasticbeanstalk.com/health
- **Frontend**: React + Vite + Tailwind

## Features
- **Upload image or paste URL** to search visually similar products
- **Filters**: category, min similarity threshold, Top‑N limit, brand/gender refinement
- **Scores**: cosine similarity shown per result
- **Responsive UI** with motion and toasts

## Architecture
- `backend/` – FastAPI service
  - Endpoints: `GET /health`, `GET /api/categories`, `POST /api/search`, `POST /api/search-url`
  - Uses OpenCLIP (ViT‑B/32) to embed queries and a prebuilt index to search
  - Serves static images from `/static` (if bundled) and can mount a local dataset at `/dataset` for local dev
- `frontend/` – Vite React SPA
  - Axios client base URL from `VITE_API_BASE` or defaults to deployed backend
  - Vite dev server with proxy (to `http://localhost:8000` for local backend)
- `backend/data/` – prebuilt index files: `products.json`, `embeddings.npy`, `id_to_index.json`

## Repository structure
- `backend/app/main.py` – API and startup hooks
- `backend/app/index_store.py` – loads index and searches
- `backend/app/clip_model.py` – CLIP model helpers
- `backend/scripts/build_index.py` – build index from a dataset
- `frontend/` – React app; `src/App.tsx` is the main UI
- `fashion-dataset/` – local dataset used for index building (not used in production unless bundled)

## Local development

### 1) Backend (FastAPI)
Requirements: Python 3.11, virtualenv

```bash
# From repo root
python3 -m venv .venv
. .venv/bin/activate
pip install -r backend/requirements.txt

# Build a small index from the local dataset (optional; needed for local images)
python backend/scripts/build_index.py \
  --dataset-root fashion-dataset \
  --limit 150 \
  --out-dir backend/data \
  --static-dir backend/static/images

# Start backend on 8000
uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload
# Health check: http://127.0.0.1:8000/health
```

### 2) Frontend (Vite + React)

```bash
# In frontend/
npm install
npm run dev
# Open http://localhost:5174
```

By default, Vite proxies `/api` to `http://localhost:8000` (see `frontend/vite.config.ts`).
If your backend runs elsewhere, set an env var:

```bash
# In frontend/
VITE_API_BASE=http://127.0.0.1:8001 npm run dev
```

## Production deployment

### Backend (Render)
- Root Directory: `backend/`
- runtime: pin Python via `backend/runtime.txt` (e.g., `3.11.9`)
- Build Command: `pip install --upgrade pip && pip install -r requirements.txt`
- Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`

Images in `products.json` should be one of:
- `/static/images/...` if you bundled images into the repo (recommended)
- Public HTTPS URLs (CDN/object storage)

To bundle images, (re)build the index without `--link-dataset` and commit `backend/static/images/`.

### Frontend (Netlify)
- Deploy the `frontend/` as a Vite app or any static host
- The app uses `VITE_API_BASE` when provided; otherwise defaults to the deployed backend URL set in `frontend/src/App.tsx`
- Live: https://visual-prouct-matcher.netlify.app/

## API

```
GET  /health
GET  /api/categories
POST /api/search      (multipart/form-data: file; query: topN, minScore, category)
POST /api/search-url  (json: { image_url }; query: topN, minScore, category)
```

Response item:

```json
{
  "id": "string",
  "name": "string",
  "category": "string",
  "image_url": "string",
  "price": 0,
  "brand": "string",
  "score": 0.85
}
```

## Troubleshooting
- **ECONNREFUSED in Vite**: backend not running or wrong port; start FastAPI on 8000 or set `VITE_API_BASE`.
- **ModuleNotFoundError: app**: run Uvicorn from repo root with `backend.app.main:app` or from `backend/` with `app.main:app`.
- **Broken images on Render**: ensure `image_url` points to `/static/images/...` (bundled) or public HTTPS URLs.
- **Render build errors (Pillow/torch)**: pin Python 3.11 via `backend/runtime.txt`.

