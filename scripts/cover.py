"""Encode the v2 poster with the JPEG settings of the original delivery."""
import sys
from PIL import Image

if __name__ == "__main__":
    with Image.open(sys.argv[1]) as frame:
        frame.convert("RGB").save(sys.argv[2], format="JPEG", quality=96,
                                  subsampling=0, optimize=True, progressive=False)
