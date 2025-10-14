import torch
import open_clip
from PIL import Image
from typing import Tuple, List

_model_cache = {
    "model": None,
    "preprocess": None,
    "tokenizer": None,
    "device": None,
}


def get_clip() -> Tuple[torch.nn.Module, any, any, torch.device]:
    if _model_cache["model"] is not None:
        return _model_cache["model"], _model_cache["preprocess"], _model_cache["tokenizer"], _model_cache["device"]

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model, _, preprocess = open_clip.create_model_and_transforms(
        model_name="ViT-B-32",
        pretrained="openai",
        device=device,
    )
    model.eval()
    tokenizer = open_clip.get_tokenizer("ViT-B-32")

    _model_cache["model"] = model
    _model_cache["preprocess"] = preprocess
    _model_cache["tokenizer"] = tokenizer
    _model_cache["device"] = device
    return model, preprocess, tokenizer, device


def embed_image(model, preprocess, image: Image.Image, device) -> torch.Tensor:
    with torch.no_grad():
        img = preprocess(image).unsqueeze(0).to(device)
        feats = model.encode_image(img)
        feats = feats / feats.norm(dim=-1, keepdim=True)
        return feats.squeeze(0).detach().cpu()


def embed_text(model, tokenizer, prompts: List[str], device) -> torch.Tensor:
    """Return L2-normalized text embeddings for a list of prompts (shape [N, D])."""
    with torch.no_grad():
        tokens = tokenizer(prompts).to(device)
        feats = model.encode_text(tokens)
        feats = feats / feats.norm(dim=-1, keepdim=True)
        return feats.detach().cpu()
