# Turns the raw pictures made by images.mjs into WebP / PNG / JPEG files.
import json
import os
import sys

from PIL import Image

for job in json.load(open(sys.argv[1], encoding="utf-8")):
    with open(job["raw"], "rb") as raw:
        picture = Image.frombytes("RGB", (job["width"], job["height"]), raw.read())
    options = {"quality": job["quality"]}
    if job["file"].endswith(".webp"):
        options["method"] = 5
        options["lossless"] = job["lossless"]
    picture.save(job["file"], **options)
    print(os.path.basename(job["file"]), picture.width, "x", picture.height, os.path.getsize(job["file"]) // 1024, "KB")
