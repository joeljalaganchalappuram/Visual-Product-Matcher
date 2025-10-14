from fastapi import FastAPI, UploadFile, File, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from typing import List, Optional
import io
import numpy as np
import torch
from PIL import Image
import requests

from .clip_model import get_clip, embed_image, embed_text
from .index_store import IndexStore, SearchResult

app = FastAPI(title="Visual Product Matcher API", version="0.1.0")

# CORS: allow all by default for dev; restrict in production
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

index_store: Optional[IndexStore] = None
_clip_ready = False
_clip_pack = None  # (model, preprocess, tokenizer, device)


class SearchResponseItem(BaseModel):
    id: str
    name: Optional[str]
    category: Optional[str]
    image_url: str
    price: Optional[float] = None
    brand: Optional[str] = None
    score: float


class UrlSearchRequest(BaseModel):
    image_url: str


@app.on_event("startup")
def _load_index_on_startup():
    global index_store
    global _clip_ready, _clip_pack
    index_store = IndexStore()
    index_store.load()
    # Mount static files for serving images if directory exists
    import os
    static_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "static")
    if os.path.isdir(static_dir):
        # Mount only once
        try:
            app.mount("/static", StaticFiles(directory=static_dir), name="static")
        except Exception:
            pass
    # Also try mounting the dataset root at /dataset for faster local serving
    try:
        import os
        project_root = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))
        dataset_root = os.path.join(project_root, "fashion-dataset")
        if os.path.isdir(dataset_root):
            try:
                app.mount("/dataset", StaticFiles(directory=dataset_root), name="dataset")
            except Exception:
                pass
    except Exception:
        pass

    # Warm CLIP once
    try:
        _clip_pack = get_clip()
        _clip_ready = True
    except Exception:
        _clip_ready = False


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/api/products")
def list_products(category: Optional[str] = None, q: Optional[str] = None):
    if index_store is None:
        raise HTTPException(status_code=503, detail="Index not loaded")
    items = index_store.products
    if category:
        cn = (category or "").strip().lower()
        items = [p for p in items if (p.get("category") or "") == cn]
    if q:
        qs = q.lower()
        items = [p for p in items if qs in (p.get("name") or "").lower()]
    return items


@app.get("/api/categories")
def list_categories():
    if index_store is None:
        raise HTTPException(status_code=503, detail="Index not loaded")
    return index_store.categories()


@app.post("/api/search", response_model=List[SearchResponseItem])
async def search(
    file: Optional[UploadFile] = File(default=None),
    topN: int = Query(12, ge=1, le=50),
    minScore: float = Query(0.0, ge=0.0, le=1.0),
    category: Optional[str] = Query(default=None),
    body: Optional[UrlSearchRequest] = None,
):
    if index_store is None:
        raise HTTPException(status_code=503, detail="Index not loaded")

    image: Optional[Image.Image] = None

    if file is not None:
        content = await file.read()
        try:
            image = Image.open(io.BytesIO(content)).convert("RGB")
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Invalid image upload: {e}")

    elif body and body.image_url:
        try:
            headers = {
                "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
                "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
            }
            resp = requests.get(body.image_url, timeout=20, headers=headers, allow_redirects=True)
            resp.raise_for_status()
            ctype = resp.headers.get("content-type", "").lower()
            if "image" not in ctype:
                raise HTTPException(status_code=400, detail=f"URL did not return an image (content-type: {ctype})")
            image = Image.open(io.BytesIO(resp.content)).convert("RGB")
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Failed to fetch image_url: {e}")

    else:
        raise HTTPException(status_code=400, detail="Provide either a file or image_url")

    # Pull CLIP pack (warmed at startup)
    try:
        model, preprocess, tokenizer, device = _clip_pack if _clip_pack else get_clip()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load CLIP: {e}")
    try:
        qvec = embed_image(model, preprocess, image, device)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to embed query image: {e}")

    # If category not provided, infer via zero-shot over dataset categories
    cat_norm: Optional[str] = None
    if not category:
        cats = index_store.categories()
        if cats:
            # Build prompts
            prompts = [f"a photo of a {c}" for c in cats]
            try:
                tvecs = embed_text(model, tokenizer, prompts, device)  # [C, D]
                # Compute similarity between image and each category text
                # qvec: [D], tvecs: [C, D] → sims: [C]
                q = qvec / qvec.norm()
                sims = (tvecs @ q.unsqueeze(-1)).squeeze(-1)  # type: ignore
                best_idx = int(sims.argmax().item())
                cat_norm = cats[best_idx]
            except Exception:
                cat_norm = None
    else:
        cat_norm = (category or "").strip().lower()

    # Search with category constraint (if inferred or provided)
    results: List[SearchResult] = index_store.search(qvec, topN=topN, min_score=minScore, category=cat_norm)

    # Shape response
    return [
        SearchResponseItem(
            id=r.product["id"],
            name=r.product.get("name"),
            category=r.product.get("category"),
            image_url=r.product["image_url"],
            price=r.product.get("price"),
            brand=r.product.get("brand"),
            score=float(r.score),
        )
        for r in results
    ]


@app.post("/api/search-url", response_model=List[SearchResponseItem])
def search_url(
    req: UrlSearchRequest,
    topN: int = Query(12, ge=1, le=50),
    minScore: float = Query(0.0, ge=0.0, le=1.0),
    category: Optional[str] = Query(default=None),
):
    if index_store is None:
        raise HTTPException(status_code=503, detail="Index not loaded")

    # Fetch image with browser-like headers
    try:
        headers = {
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
            "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
            "Referer": req.image_url.split("/", 3)[0] + "//" + req.image_url.split("/", 3)[2] if "://" in req.image_url else "",
        }
        resp = requests.get(req.image_url, timeout=20, headers=headers, allow_redirects=True)
        resp.raise_for_status()
        ctype = resp.headers.get("content-type", "").lower()
        if "image" not in ctype:
            raise HTTPException(status_code=400, detail=f"URL did not return an image (content-type: {ctype})")
        image = Image.open(io.BytesIO(resp.content)).convert("RGB")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to fetch image_url: {e}")

    # Embed and search
    try:
        model, preprocess, tokenizer, device = _clip_pack if _clip_pack else get_clip()
        qvec = embed_image(model, preprocess, image, device)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to embed query image: {e}")

    # Infer category if not provided
    cat_norm: Optional[str] = None
    if not category:
        cats = index_store.categories()
        if cats:
            prompts = [f"a photo of a {c}" for c in cats]
            try:
                tvecs = embed_text(model, tokenizer, prompts, device)
                q = qvec / qvec.norm()
                sims = (tvecs @ q.unsqueeze(-1)).squeeze(-1)  # type: ignore
                best_idx = int(sims.argmax().item())
                cat_norm = cats[best_idx]
            except Exception:
                cat_norm = None
    else:
        cat_norm = (category or "").strip().lower()

    results: List[SearchResult] = index_store.search(qvec, topN=topN, min_score=minScore, category=cat_norm)

    return [
        SearchResponseItem(
            id=r.product["id"],
            name=r.product.get("name"),
            category=r.product.get("category"),
            image_url=r.product["image_url"],
            price=r.product.get("price"),
            brand=r.product.get("brand"),
            score=float(r.score),
        )
        for r in results
    ]
