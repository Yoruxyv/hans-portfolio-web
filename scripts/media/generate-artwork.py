# Copyright (c) 2026 Hans Valerie (Yoruxyv)
# SPDX-License-Identifier: AGPL-3.0-only
# Original implementation only. See docs/licensing.md for exclusions.
"""Reproduce the checked-in responsive artwork from the canonical JPEG."""

import hashlib
import io
import json
from pathlib import Path

from PIL import Image, __version__, _avif, features


def sha256(data):
    """Hashes exact file or color-profile bytes for manifest comparison.

    Args:
        data: Raw bytes without text decoding or normalization.

    Returns:
        The lowercase hexadecimal SHA-256 digest.
    """
    return hashlib.sha256(data).hexdigest()


def main():
    """Rebuilds the approved AVIF files using the recorded encoder stack.

    All renditions must match before the first write. A filesystem failure
    during publication can still leave only some files replaced.

    Raises:
        ValueError: Source properties or encoded outputs differ from provenance.
        RuntimeError: Pillow or its codec versions differ from the recorded build.
        OSError: A source cannot be read or an output cannot be written.
    """
    root = Path(__file__).resolve().parents[2]
    data = json.loads((root / "src/content/provenance.json").read_text(encoding="utf-8"))
    artwork = data["artwork"]
    delivery = artwork["delivery"]
    media = root / "public/media"
    source = (media / artwork["file"]).read_bytes()
    if sha256(source) != artwork["sha256"]:
        raise ValueError("The canonical artwork checksum does not match.")
    if (
        __version__ != delivery["pillow"]
        or features.version(delivery["format"]) != delivery["library"]
        or _avif.codec_versions() != delivery["codecVersions"]
    ):
        raise RuntimeError("Use the Pillow and codec versions recorded in provenance.json.")

    outputs = {}
    with Image.open(io.BytesIO(source)) as original:
        icc = original.info["icc_profile"]
        if list(original.size) != artwork["pixelDimensions"]:
            raise ValueError("The canonical artwork dimensions do not match.")
        if sha256(icc) != delivery["sourceIccSha256"]:
            raise ValueError("The canonical artwork color profile does not match.")
        resampling = Image.Resampling[delivery["resampling"].upper()]
        for rendition in delivery["renditions"]:
            size = (rendition["width"], rendition["height"])
            with original.resize(size, resampling) as resized:
                output = io.BytesIO()
                resized.save(
                    output,
                    format=delivery["format"].upper(),
                    quality=rendition["quality"],
                    icc_profile=icc,
                    **delivery["options"],
                )
            asset = output.getvalue()
            if len(asset) != rendition["bytes"] or sha256(asset) != rendition["sha256"]:
                raise ValueError(f"Encoder output differs for {rendition['file']}.")
            outputs[rendition["file"]] = asset
    for name, asset in outputs.items():
        (media / name).write_bytes(asset)
        print(f"{name}  {len(asset)} bytes  {sha256(asset)}")


if __name__ == "__main__":
    main()
