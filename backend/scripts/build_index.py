#!/usr/bin/env python3
"""
Builds a products catalog and CLIP embeddings from the local fashion dataset.

Inputs:
- --dataset-root: path to dataset root containing `images/` and `styles/`
- --limit: number of items to include (default: 150)
- --out-dir: output dir for products.json, embeddings.npy, id_to_index.json (default: backend/data)
- --static-dir: directory to copy images for serving (default: backend/static/images)

Products schema:
[{ id, name, category, image_url, price, brand }]

Embeddings are stored as L2-normalized float32 in embeddings.npy aligned with `id_to_index.json` mapping.
"""
import argparse
import json
import os
from pathlib import Path
from typing import Dict, Any, List

import numpy as np
from PIL import Image
import torch
import open_clip

DATA_FIELDS = {
    "name": ["productDisplayName", "product", "name"],
    "category": ["displayCategories", "category"],
    "price": ["discountedPrice", "price"],
    "brand": ["brandName", "brand"],
}

# Coarse category normalization for fashion items
CATEGORY_MAP = {
    # footwear
    "shoe": "shoes", "shoes": "shoes", "sneaker": "shoes", "sneakers": "shoes", "boot": "shoes", "boots": "shoes", "heel": "shoes", "sandals": "shoes",
    # tops
    "top": "top", "t-shirt": "top", "tshirt": "top", "tee": "top", "shirt": "top", "sweater": "top", "jumper": "top", "blouse": "top",
    # outerwear
    "jacket": "jacket", "coat": "jacket", "hoodie": "hoodie", "sweatshirt": "hoodie",
    # bottoms
    "bottom": "bottom", "jeans": "bottom", "trousers": "bottom", "pants": "bottom", "short": "bottom", "shorts": "bottom", "skirt": "bottom",
    # dresses
    "dress": "dress", "dresses": "dress",
    # bags & accessories
    "bag": "bag", "handbag": "bag", "backpack": "bag", "accessories": "accessories", "socks": "accessories", "belt": "accessories", "cap": "accessories",
}

def normalize_category(raw: str) -> str:
    s = (raw or "").strip().lower()
    if not s:
        return ""
    # pick first token match if composite like "Accessories - Socks"
    tokens = [t.strip() for t in s.replace("/", " ").replace("-", " ").split() if t.strip()]
    for t in tokens:
        if t in CATEGORY_MAP:
            return CATEGORY_MAP[t]
    # fallback: if raw category exactly fits
    return CATEGORY_MAP.get(s, s)


def pick(d: Dict[str, Any], keys: List[str]):
    for k in keys:
        v = d.get(k)
        if v is not None and v != "":
            return v
    return None


def load_style(style_path: Path) -> Dict[str, Any]:
    try:
        with style_path.open("r", encoding="utf-8") as f:
            j = json.load(f)
        # Some files wrap the payload under `data`
        if isinstance(j, dict) and "data" in j and isinstance(j["data"], dict):
            return j["data"]
        return j if isinstance(j, dict) else {}
    except Exception:
        return {}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dataset-root", required=True)
    parser.add_argument("--limit", type=int, default=150)
    parser.add_argument("--out-dir", default=str(Path(__file__).resolve().parents[1] / "data"))
    parser.add_argument("--static-dir", default=str(Path(__file__).resolve().parents[1] / "static" / "images"))
    parser.add_argument("--link-dataset", action="store_true", help="Do not copy images; point image_url to /dataset/<relative> for faster builds")
    args = parser.parse_args()

    root = Path(args.dataset_root)
    # Discover all image roots named 'images' anywhere under dataset root
    image_roots = [p for p in root.rglob('images') if p.is_dir()]
    # If none found, fallback to conventional layout
    if not image_roots:
        image_roots = [root / "images"]
    # Pre-compute total count
    def iter_image_files():
        for img_root in image_roots:
            for p in img_root.rglob('*'):
                if p.is_file() and p.suffix.lower() in {'.jpg', '.jpeg', '.png', '.webp'}:
                    yield (img_root, p)
    out_dir = Path(args.out_dir)
    static_dir = Path(args.static_dir)

    out_dir.mkdir(parents=True, exist_ok=True)
    if not args.link_dataset:
        static_dir.mkdir(parents=True, exist_ok=True)

    # Prepare CLIP
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model, _, preprocess = open_clip.create_model_and_transforms(
        model_name="ViT-B-32",
        pretrained="openai",
        device=device,
    )
    model.eval()

    products: List[Dict[str, Any]] = []
    embeddings: List[torch.Tensor] = []
    id_to_index: Dict[str, int] = {}

    count = 0
    total = sum(1 for _ in iter_image_files())
    unlimited = args.limit is None or args.limit <= 0
    seen_ids = set()
    for img_root, img_path in iter_image_files():
        if (not unlimited) and count >= args.limit:
            break
        pid = img_path.stem  # filename without extension
        if pid in seen_ids:
            continue
        # Locate a styles directory near this images dir
        styles_dir = img_root.parent / 'styles'
        style_path = styles_dir / f"{pid}.json" if styles_dir.is_dir() else Path('')
        meta = load_style(style_path) if style_path and style_path.exists() else {}

        # Extract fields
        name = pick(meta, DATA_FIELDS["name"]) or f"Item {pid}"
        raw_category = pick(meta, DATA_FIELDS["category"]) or meta.get("subCategory", {}).get("categoryName") or ""
        category = normalize_category(str(raw_category)) or "unknown"
        price = pick(meta, DATA_FIELDS["price"]) or 0
        brand = pick(meta, DATA_FIELDS["brand"]) or ""

        # Load image (no copy if linking dataset)
        try:
            img = Image.open(img_path).convert("RGB")
            # Embed
            with torch.no_grad():
                t = preprocess(img).unsqueeze(0).to(device)
                feats = model.encode_image(t)
                feats = feats / feats.norm(dim=-1, keepdim=True)
                embeddings.append(feats.squeeze(0).cpu())
        except Exception:
            continue

        if args.link_dataset:
            # Build /dataset relative URL
            rel = img_path.resolve().relative_to(root.resolve())
            image_url = f"/dataset/{rel.as_posix()}"
        else:
            dest_path = static_dir / f"{pid}.jpg"
            try:
                img.save(dest_path, format="JPEG", quality=85, optimize=True, progressive=True)
            except Exception:
                pass
            image_url = f"/static/images/{pid}.jpg"
        products.append({
            "id": str(pid),
            "name": name,
            "category": str(category),
            "image_url": image_url,
            "price": float(price) if isinstance(price, (int, float, str)) else 0.0,
            "brand": str(brand) if brand is not None else "",
        })
        seen_ids.add(str(pid))
        id_to_index[str(pid)] = len(embeddings) - 1
        count += 1
        if count % 50 == 0:
            print(f"Processed {count}/{total} images...")

    if not embeddings:
        raise SystemExit("No embeddings were generated. Check dataset paths.")

    mat = torch.stack(embeddings, dim=0)
    mat = mat / mat.norm(dim=-1, keepdim=True)

    # Save outputs
    with (out_dir / "products.json").open("w", encoding="utf-8") as f:
        json.dump(products, f, ensure_ascii=False, indent=2)

    np.save(out_dir / "embeddings.npy", mat.numpy().astype(np.float32))

    with (out_dir / "id_to_index.json").open("w", encoding="utf-8") as f:
        json.dump(id_to_index, f)

    print(f"Wrote {len(products)} products → {out_dir}")
    print(f"Static images in: {static_dir}")


if __name__ == "__main__":
    main()
