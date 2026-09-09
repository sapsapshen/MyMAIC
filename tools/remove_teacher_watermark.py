"""Teacher avatar watermark tooling.

History:
- Early OpenCV inpaint/clone passes struggled with the translucent 摄图网 overlay
  and sometimes damaged chin/lips.
- Current production source is a clean regenerated portrait without watermark:
  public/avatars/female-teacher.png
  (also mirrored to remotion-composition/public/female-teacher.png)

Original watermarked backup is kept at:
  public/avatars/female-teacher.png.bak

Clean master copy:
  public/avatars/female-teacher-clean-source.png
"""

from __future__ import annotations

from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[1]
CLEAN = ROOT / "public" / "avatars" / "female-teacher-clean-source.png"
TARGETS = [
    ROOT / "public" / "avatars" / "female-teacher.png",
    ROOT / "src" / "components" / "remotion-composition" / "public" / "female-teacher.png",
]


def main() -> None:
    if not CLEAN.exists():
        raise SystemExit(f"Missing clean source: {CLEAN}")
    for target in TARGETS:
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(CLEAN, target)
        print(f"Synced clean avatar -> {target}")


if __name__ == "__main__":
    main()
