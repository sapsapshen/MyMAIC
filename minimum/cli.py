from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import sys
from pathlib import Path


def bootstrap_hf_endpoint() -> str:
    mirror = str(os.getenv("HF_MIRROR") or "huggingface").strip().lower()
    argv = sys.argv[1:]

    for index, token in enumerate(argv):
        if token == "--mirror" and index + 1 < len(argv):
            mirror = str(argv[index + 1]).strip().lower()
        elif token.startswith("--mirror="):
            mirror = token.split("=", 1)[1].strip().lower()

    if mirror == "hf-mirror":
        os.environ["HF_ENDPOINT"] = "https://hf-mirror.com"
    else:
        os.environ.pop("HF_ENDPOINT", None)

    os.environ["HF_MIRROR"] = mirror

    return mirror


BOOTSTRAP_MIRROR = bootstrap_hf_endpoint()

import numpy as np
import soundfile as sf
import torch

import audiodit
from audiodit import AudioDiTModel
from transformers import AutoTokenizer

# Mirror endpoint configuration for faster downloads in China:
# - hf-mirror (推荐): --mirror hf-mirror  → https://hf-mirror.com
# - HuggingFace (default): --mirror huggingface or omit
#
# Environment variable alternative (set before running):

DEFAULT_HF_MODEL_ID = "meituan-longcat/LongCat-AudioDiT-1B"
DEFAULT_TEXT_ENCODER_MODEL = "google/umt5-base"
LOCAL_TEXT_ENCODER_DIRNAME = "text_encoder"
MODEL_WEIGHT_FILES = ("model.safetensors", "pytorch_model.bin")
TOKENIZER_MODEL_FILES = ("spiece.model", "tokenizer.json")
DEFAULT_LOCAL_MODEL_DIR = str((Path(__file__).resolve().parent / "model").resolve())
READY_SENTINEL_FILENAME = ".minimum-tts-ready.json"


def normalize_hf_repo_id(value: str) -> str | None:
    candidate = str(value or "").strip()
    if not candidate:
        return None

    if candidate.startswith("hf://"):
        candidate = candidate[5:]
    elif candidate.startswith("hf:"):
        candidate = candidate[3:]
    else:
        return None

    return candidate if re.fullmatch(r"[\w.-]+/[\w.-]+", candidate) else None


def is_bare_hf_repo_id(value: str) -> bool:
    candidate = str(value or "").strip()
    if not candidate or candidate.startswith("hf:") or candidate.startswith("hf://"):
        return False

    if not re.fullmatch(r"[\w.-]+/[\w.-]+", candidate):
        return False

    org, repo = candidate.split("/", 1)
    return (
        "-" in org
        or "-" in repo
        or any(char.isupper() for char in repo)
        or any(char.isdigit() for char in repo)
    )


def looks_like_hf_repo_id(value: str) -> bool:
    return normalize_hf_repo_id(value) is not None or is_bare_hf_repo_id(value)


def has_local_model_weights(model_dir: Path) -> bool:
    return any((model_dir / filename).exists() for filename in MODEL_WEIGHT_FILES)


def has_local_model_assets(model_dir: Path) -> bool:
    return (model_dir / "config.json").exists() and has_local_model_weights(model_dir)


def has_local_tokenizer_files(tokenizer_dir: Path) -> bool:
    has_tokenizer_config = (tokenizer_dir / "tokenizer_config.json").exists()
    has_tokenizer_model = any((tokenizer_dir / filename).exists() for filename in TOKENIZER_MODEL_FILES)
    return has_tokenizer_config and has_tokenizer_model


def get_repo_cache_dir_name(repo_id: str) -> str:
    return f"models--{repo_id.strip().replace('/', '--')}"


def find_cached_snapshot_dir(cache_root: Path, repo_id: str, validator) -> Path | None:
    snapshots_dir = cache_root / get_repo_cache_dir_name(repo_id) / "snapshots"
    if not snapshots_dir.exists():
        return None

    candidates = sorted(
        [entry for entry in snapshots_dir.iterdir() if entry.is_dir()],
        key=lambda entry: entry.stat().st_mtime,
        reverse=True,
    )

    for snapshot_dir in candidates:
        if validator(snapshot_dir):
            return snapshot_dir

    return None


def hydrate_local_assets_from_cache(cache_root: Path, repo_id: str, target_dir: Path, validator, label: str) -> bool:
    snapshot_dir = find_cached_snapshot_dir(cache_root, repo_id, validator)
    if snapshot_dir is None:
        return False

    target_dir.mkdir(parents=True, exist_ok=True)
    shutil.copytree(snapshot_dir, target_dir, dirs_exist_ok=True)
    print(f"[{label}] Reused cached snapshot '{snapshot_dir}' -> '{target_dir}'", flush=True)
    return True


def write_local_ready_sentinel(model_dir: Path, tokenizer_dir: Path, model_source: str, tokenizer_source: str) -> None:
    payload = {
        "model_dir": str(model_dir),
        "tokenizer_dir": str(tokenizer_dir),
        "model_source": model_source,
        "tokenizer_source": tokenizer_source,
    }
    (model_dir / READY_SENTINEL_FILENAME).write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def ensure_local_model_assets(model_dir_arg: str) -> tuple[str, str | None]:
    from huggingface_hub import snapshot_download

    requested = str(model_dir_arg or "").strip()
    normalized_repo_id = normalize_hf_repo_id(requested)
    if normalized_repo_id:
        return normalized_repo_id, None
    if is_bare_hf_repo_id(requested):
        return requested, None

    local_model_dir = Path(requested).expanduser().resolve()
    local_model_dir.mkdir(parents=True, exist_ok=True)

    model_source = str(os.getenv("MINIMUM_TTS_MODEL_SOURCE") or DEFAULT_HF_MODEL_ID).strip() or DEFAULT_HF_MODEL_ID
    if not has_local_model_assets(local_model_dir):
        hydrate_local_assets_from_cache(local_model_dir, model_source, local_model_dir, has_local_model_assets, "model")

    if not has_local_model_assets(local_model_dir):
        print(f"[model] Local weights missing at '{local_model_dir}', downloading from '{model_source}' ...", flush=True)
        snapshot_download(repo_id=model_source, local_dir=str(local_model_dir))

    tokenizer_source = str(os.getenv("MINIMUM_TTS_TEXT_ENCODER_MODEL") or DEFAULT_TEXT_ENCODER_MODEL).strip() or DEFAULT_TEXT_ENCODER_MODEL
    local_tokenizer_dir = local_model_dir / LOCAL_TEXT_ENCODER_DIRNAME
    if not has_local_tokenizer_files(local_tokenizer_dir):
        hydrate_local_assets_from_cache(local_model_dir, tokenizer_source, local_tokenizer_dir, has_local_tokenizer_files, "tokenizer")

    if not has_local_tokenizer_files(local_tokenizer_dir):
        print(f"[tokenizer] Local tokenizer missing at '{local_tokenizer_dir}', downloading from '{tokenizer_source}' ...", flush=True)
        snapshot_download(repo_id=tokenizer_source, local_dir=str(local_tokenizer_dir))

    return str(local_model_dir), str(local_tokenizer_dir)
#   $env:HF_MIRROR="hf-mirror"   # PowerShell
#   export HF_MIRROR=hf-mirror   # bash
#
# Pre-download model (run once before first synthesis):
#   python cli.py --output_audio nul --mirror hf-mirror --download-only
#
# Synthesis example:
#   echo "你好，这是一个测试" | python cli.py --output_audio test.wav --mirror hf-mirror


def split_sentences(text: str) -> list[str]:
    parts = [part.strip() for part in re.split(r"(?<=[。！？])", text) if part.strip()]
    return parts if parts else [text.strip()]


def estimate_duration_seconds(text: str, seconds_per_zh_char: float, min_seconds: float, max_seconds: float) -> float:
    content = re.sub(r"\s+", "", text)
    zh_chars = sum(1 for char in content if "\u4e00" <= char <= "\u9fff")
    other_chars = len(content) - zh_chars
    estimated = zh_chars * seconds_per_zh_char + other_chars * 0.18
    punctuation_bonus = sum(0.12 for char in content if char in "，、；：。！？—")
    return max(min_seconds, min(max_seconds, estimated + punctuation_bonus))


def resolve_device(device_arg: str) -> tuple[torch.device, str]:
    requested = (device_arg or "auto").strip().lower()

    cuda_available = torch.cuda.is_available()
    if requested == "cuda":
        if not cuda_available:
            raise RuntimeError("CUDA was requested but is not available on this machine.")
        return torch.device("cuda"), "cuda"

    if requested == "cpu":
        return torch.device("cpu"), "cpu"

    # auto: prefer CUDA and force GPU acceleration when available
    if cuda_available:
        return torch.device("cuda"), "cuda"
    return torch.device("cpu"), "cpu"


def read_stdin_text() -> str:
    raw = sys.stdin.buffer.read()
    if not raw:
        return ""
    try:
        return raw.decode("utf-8").strip()
    except UnicodeDecodeError:
        return raw.decode(sys.stdin.encoding or "utf-8", errors="replace").strip()


def load_batch_manifest(manifest_path: str) -> list[dict[str, str]]:
    with open(manifest_path, "r", encoding="utf-8") as file:
        payload = json.load(file)

    if not isinstance(payload, list) or not payload:
        raise ValueError("Batch manifest must be a non-empty JSON array.")

    items: list[dict[str, str]] = []
    for index, entry in enumerate(payload, start=1):
        if not isinstance(entry, dict):
            raise ValueError(f"Batch manifest item {index} must be an object.")

        text = str(entry.get("text") or "").strip()
        output_audio = str(entry.get("output_audio") or "").strip()
        if not text:
            raise ValueError(f"Batch manifest item {index} is missing text.")
        if not output_audio:
            raise ValueError(f"Batch manifest item {index} is missing output_audio.")

        items.append({"text": text, "output_audio": output_audio})

    return items


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate slower chunked TTS with AudioDiT")
    parser.add_argument("--output_audio", required=True, help="Output wav path")
    parser.add_argument("--model_dir", default=DEFAULT_LOCAL_MODEL_DIR, help="Local model path, or explicit HF id like hf:org/repo")
    parser.add_argument("--text_file", help="UTF-8 text file to read input from")
    parser.add_argument("--batch_manifest", help="JSON file containing [{'text': ..., 'output_audio': ...}] for batch synthesis")
    parser.add_argument("--nfe", type=int, default=8, help="Number of ODE steps")
    parser.add_argument("--guidance_method", choices=["cfg", "apg"], default="apg")
    parser.add_argument("--guidance_strength", type=float, default=4.0)
    parser.add_argument("--seconds_per_zh_char", type=float, default=0.30)
    parser.add_argument("--pause_ms", type=int, default=380)
    parser.add_argument("--seed", type=int, default=1024)
    parser.add_argument("--device", choices=["auto", "cuda", "cpu"], default="auto",
                        help="Device strategy: auto(prefer CUDA), cuda(force CUDA), cpu(force CPU)")
    parser.add_argument("--mirror", choices=["huggingface", "hf-mirror"], default=None,
                        help="Model download mirror: 'hf-mirror' for China (hf-mirror.com), default=huggingface")
    parser.add_argument("--download-only", action="store_true",
                        help="Download and cache model only, do not synthesise (run once before first use)")
    args = parser.parse_args()

    # Configure mirror endpoint — must be set before any huggingface_hub import resolves
    mirror = args.mirror or os.getenv("HF_MIRROR", BOOTSTRAP_MIRROR or "huggingface")
    if mirror == "hf-mirror":
        print("[mirror] Using hf-mirror.com (国内加速)", flush=True)
    # else: default HuggingFace endpoint

    batch_items = load_batch_manifest(args.batch_manifest) if args.batch_manifest else []

    if args.text_file:
        with open(args.text_file, "r", encoding="utf-8") as file:
            raw_text = file.read().strip()
    else:
        raw_text = read_stdin_text()

    if not raw_text and not args.download_only and not batch_items:
        raise ValueError("No input text provided on stdin.")

    device, resolved_device = resolve_device(args.device)
    if resolved_device == "cuda":
        device_name = torch.cuda.get_device_name(torch.cuda.current_device())
        print(f"[device] Using CUDA GPU: {device_name}", flush=True)
    else:
        print("[device] Using CPU", flush=True)

    torch.manual_seed(args.seed)
    if resolved_device == "cuda":
        torch.cuda.manual_seed(args.seed)

    # Load (and auto-cache) model — downloads on first run, loads from cache thereafter
    model_load_path, local_tokenizer_dir = ensure_local_model_assets(args.model_dir)

    # Load the model from either a local directory or the provided HF repo id.
    print(f"[model] Loading '{model_load_path}' …", flush=True)
    try:
        model = AudioDiTModel.from_pretrained(model_load_path).to(device)
    except OSError as e:
        error_msg = str(e)
        if "model.safetensors" in error_msg or "pytorch_model.bin" in error_msg or "no file named" in error_msg.lower():
            endpoint = os.environ.get("HF_ENDPOINT", "https://huggingface.co")
            print(f"Error: model weights not found at '{model_load_path}'", file=sys.stderr)
            print(f"       endpoint used: {endpoint}", file=sys.stderr)
            print("Tips:", file=sys.stderr)
            print("  1. Use China mirror: --mirror hf-mirror", file=sys.stderr)
            print("  2. Pre-download: python cli.py --output_audio nul --mirror hf-mirror --download-only", file=sys.stderr)
            print("  3. Pass a local path: --model_dir D:/models/audiodit", file=sys.stderr)
            raise
        else:
            raise

    tokenizer_source_id = str(os.getenv("MINIMUM_TTS_TEXT_ENCODER_MODEL") or DEFAULT_TEXT_ENCODER_MODEL).strip() or DEFAULT_TEXT_ENCODER_MODEL
    tokenizer_source = local_tokenizer_dir or model.config.text_encoder_model
    tokenizer = AutoTokenizer.from_pretrained(tokenizer_source)

    if local_tokenizer_dir and not looks_like_hf_repo_id(model_load_path):
        model_source_id = str(os.getenv("MINIMUM_TTS_MODEL_SOURCE") or DEFAULT_HF_MODEL_ID).strip() or DEFAULT_HF_MODEL_ID
        write_local_ready_sentinel(Path(model_load_path), Path(local_tokenizer_dir), model_source_id, tokenizer_source_id)

    if args.download_only:
        print(f"[done] Model cached. Run synthesis without --download-only.", flush=True)
        return
    
    model.vae.to_half()
    model.eval()

    sr = model.config.sampling_rate
    hop = model.config.latent_hop
    max_seconds = min(28.0, float(model.config.max_wav_duration) - 1.0)
    pause = np.zeros(int(sr * args.pause_ms / 1000.0), dtype=np.float32)

    def synthesize_text(text: str) -> np.ndarray:
        sentence_wavs: list[np.ndarray] = []
        sentences = split_sentences(text)

        for index, sentence in enumerate(sentences, start=1):
            sentence = str(sentence)
            token_ids = tokenizer._tokenizer.encode(sentence).ids
            if not token_ids:
                raise ValueError("Tokenizer produced no tokens for the provided sentence.")
            inputs = {
                "input_ids": torch.tensor([token_ids], dtype=torch.long, device=device),
                "attention_mask": torch.ones((1, len(token_ids)), dtype=torch.long, device=device),
            }
            duration_seconds = estimate_duration_seconds(
                sentence,
                seconds_per_zh_char=args.seconds_per_zh_char,
                min_seconds=2.2,
                max_seconds=max_seconds,
            )
            duration_frames = max(1, int(duration_seconds * sr // hop))

            print(f"[{index}/{len(sentences)}] {duration_seconds:.2f}s -> {sentence}")
            with torch.no_grad():
                output = model(
                    input_ids=inputs["input_ids"],
                    attention_mask=inputs["attention_mask"],
                    duration=duration_frames,
                    steps=args.nfe,
                    cfg_strength=args.guidance_strength,
                    guidance_method=args.guidance_method,
                )

            wav = output.waveform.squeeze().detach().cpu().numpy().astype(np.float32)
            sentence_wavs.append(wav)

        combined: list[np.ndarray] = []
        for index, wav in enumerate(sentence_wavs):
            combined.append(wav)
            if index != len(sentence_wavs) - 1:
                combined.append(pause)

        return np.concatenate(combined) if combined else np.zeros(1, dtype=np.float32)

    if batch_items:
        total_items = len(batch_items)
        for index, item in enumerate(batch_items, start=1):
            output_audio = Path(item["output_audio"]).expanduser().resolve()
            output_audio.parent.mkdir(parents=True, exist_ok=True)
            final_wav = synthesize_text(item["text"])
            sf.write(str(output_audio), final_wav, sr)
            print(f"Saved: {output_audio} ({len(final_wav) / sr:.2f}s)")
            print(
                "__MIN_TTS_BATCH_PROGRESS__"
                + json.dumps(
                    {
                        "completed": index,
                        "total": total_items,
                        "output_audio": str(output_audio),
                    },
                    ensure_ascii=False,
                ),
                flush=True,
            )
        return

    final_wav = synthesize_text(raw_text)
    sf.write(args.output_audio, final_wav, sr)
    print(f"Saved: {args.output_audio} ({len(final_wav) / sr:.2f}s)")


if __name__ == "__main__":
    main()