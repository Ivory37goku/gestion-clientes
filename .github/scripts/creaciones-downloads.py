"""Produce the public release index consumed by Creaciones."""
import json
import re
import sys

repository = sys.argv[1]
records = json.load(sys.stdin)
releases = []
for release in records:
    tag = release.get("tag_name", "")
    if (release.get("draft") or release.get("prerelease") or
            not release.get("published_at") or not re.fullmatch(r"v\d+\.\d+\.\d+", tag)):
        continue
    prefix = f"https://github.com/{repository}/releases/download/{tag}/"
    assets = []
    for asset in release.get("assets", []):
        url = asset.get("browser_download_url", "")
        name = asset.get("name", "")
        if (asset.get("state") == "uploaded" and asset.get("size", 0) > 0
                and url.startswith(prefix) and re.search(r"\.(apk|exe|appimage|deb|rpm)$", name, re.I)
                and not re.search(r"(^|[ ._-])(debug|unsigned|preview|audit)([ ._-]|$)", name, re.I)):
            assets.append({field: asset[field] for field in ("name", "state", "size", "browser_download_url")})
    releases.append({
        "tag_name": tag,
        "published_at": release["published_at"],
        "body": release.get("body") or "",
        "assets": assets,
    })
json.dump({"schema": 1, "repository": repository, "releases": releases}, sys.stdout, ensure_ascii=False, indent=2)
print()
