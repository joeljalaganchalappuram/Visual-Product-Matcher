from __future__ import annotations
import json
import os
import io
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import torch
import requests
from PIL import Image

from .clip_model import get_clip, embed_image

DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data")
PRODUCTS_PATH = os.path.join(DATA_DIR, "products.json")
EMB_PATH = os.path.join(DATA_DIR, "embeddings.npy")
IDMAP_PATH = os.path.join(DATA_DIR, "id_to_index.json")


@dataclass
class SearchResult:
    product: Dict[str, Any]
    score: float


class IndexStore:
    def __init__(self) -> None:
        self.products: List[Dict[str, Any]] = []
        self.embeddings: Optional[torch.Tensor] = None  # shape [N, D], L2-normalized
        self.id_to_index: Dict[str, int] = {}
        self._categories: List[str] = []

    def load(self) -> None:
        os.makedirs(DATA_DIR, exist_ok=True)
        # Load products
        if not os.path.exists(PRODUCTS_PATH):
            raise FileNotFoundError(f"Missing products.json at {PRODUCTS_PATH}")
        with open(PRODUCTS_PATH, "r", encoding="utf-8") as f:
            self.products = json.load(f)
        # Normalize categories to lowercase strings
        for p in self.products:
            cat = (p.get("category") or "").strip()
            p["category"] = cat.lower() if cat else ""
        self._categories = sorted(list({p.get("category") or "" for p in self.products if p.get("category")}))
        # Load or build embeddings
        if os.path.exists(EMB_PATH) and os.path.exists(IDMAP_PATH):
            self._load_embeddings()
        else:
            # Build small embeddings set on first run for convenience
            self._build_embeddings_from_products()

    def _load_embeddings(self) -> None:
        idmap = json.loads(open(IDMAP_PATH, "r", encoding="utf-8").read())
        self.id_to_index = {str(k): int(v) for k, v in idmap.items()}
        arr = np.load(EMB_PATH)
        tensor = torch.from_numpy(arr)
        # Ensure float32 and normalized
        tensor = tensor.float()
        tensor = tensor / tensor.norm(dim=-1, keepdim=True)
        self.embeddings = tensor

    def _build_embeddings_from_products(self) -> None:
        model, preprocess, _tokenizer, device = get_clip()
        vecs: List[torch.Tensor] = []
        id_to_index: Dict[str, int] = {}
        for idx, p in enumerate(self.products):
            pid = str(p.get("id"))
            url = p.get("image_url") or p.get("url")
            if not url:
                continue
            try:
                if str(url).startswith("/static/"):
                    # Load from local static directory
                    static_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "static")
                    local_path = os.path.join(static_dir, url[len("/static/"):])
                    img = Image.open(local_path).convert("RGB")
                else:
                    resp = requests.get(url, timeout=20)
                    resp.raise_for_status()
                    img = Image.open(io.BytesIO(resp.content)).convert("RGB")
                emb = embed_image(model, preprocess, img, device)
                vecs.append(emb)
                id_to_index[pid] = len(vecs) - 1
            except Exception:
                # skip this product on failure
                continue
        if not vecs:
            raise RuntimeError("Failed to build any embeddings from products")
        mat = torch.stack(vecs, dim=0)  # [N, D]
        # Normalize
        mat = mat / mat.norm(dim=-1, keepdim=True)
        # Save
        np.save(EMB_PATH, mat.numpy())
        with open(IDMAP_PATH, "w", encoding="utf-8") as f:
            json.dump(id_to_index, f)
        # Assign to memory
        self.embeddings = mat
        self.id_to_index = id_to_index

    def search(self, query_vec: torch.Tensor, topN: int = 12, min_score: float = 0.0, category: Optional[str] = None) -> List[SearchResult]:
        if self.embeddings is None:
            raise RuntimeError("Embeddings not loaded")
        # Ensure normalized
        q = query_vec
        if q.ndim == 1:
            q = q.unsqueeze(0)
        q = q / q.norm(dim=-1, keepdim=True)
        # Cosine similarity = dot product for normalized vectors
        sims = (self.embeddings @ q.T).squeeze(-1)  # [N]
        # Build list of (product, score) with optional category filter
        results: List[Tuple[int, float]] = []
        cat_norm = (category or "").strip().lower()
        for pid, idx in self.id_to_index.items():
            score = float(sims[idx].item())
            if score < min_score:
                continue
            prod = next((p for p in self.products if str(p.get("id")) == pid), None)
            if not prod:
                continue
            if cat_norm and (prod.get("category") or "") != cat_norm:
                continue
            results.append((idx, score))
        # Sort desc and slice topN
        results.sort(key=lambda x: x[1], reverse=True)
        results = results[:topN]
        out: List[SearchResult] = []
        for idx, score in results:
            # Find product via id_to_index reverse: find pid where value==idx
            pid = next((k for k, v in self.id_to_index.items() if v == idx), None)
            prod = next((p for p in self.products if str(p.get("id")) == pid), None)
            if prod:
                out.append(SearchResult(product=prod, score=score))
        return out

    def categories(self) -> List[str]:
        return list(self._categories)
