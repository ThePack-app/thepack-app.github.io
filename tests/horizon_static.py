"""Read-only static release checks; no account, credentials or production requests."""
from pathlib import Path
from html.parser import HTMLParser
import re
from urllib.parse import urlsplit, unquote
root=Path(__file__).resolve().parents[1]
class Page(HTMLParser):
    def __init__(self):
        super().__init__(); self.ids=set(); self.refs=[]
    def handle_starttag(self, tag, attrs):
        a=dict(attrs)
        if a.get("id"): self.ids.add(a["id"])
        if tag in {"script","link","img","a"}:
            ref=a.get("src") or a.get("href")
            if ref: self.refs.append(ref)
pages={}
for p in root.glob("*.html"):
    page=Page(); page.feed(p.read_text(encoding="utf-8")); pages[p.name]=page
errors=[]
ui=(root/"aurora-ui.js").read_text(encoding="utf-8")
catalog=re.findall(r"\['([a-z]+)','[^']*','[^']*','(?:Communication|Personal|Entertainment|Account|System)','([^']+)','([^']+)'\]",ui)
assert len(catalog)==36, f"Expected 36 entries, got {len(catalog)}"
for id,kind,target in catalog:
    if f'"{id}":' not in ui: errors.append("Missing icon: "+id)
    if kind=="button" and target not in pages["index.html"].ids: errors.append("Missing button: "+target)
    if kind in {"url","admin","bond"} and not (root/urlsplit(target).path).is_file(): errors.append("Missing page: "+target)
for p in ["index.html","console.html"]:
    for ref in pages[p].refs:
        u=urlsplit(ref)
        if u.scheme or u.netloc or not u.path or u.path.startswith("/"): continue
        if not (root/unquote(u.path)).exists(): errors.append(f"{p}: missing {u.path}")
for id in ["horizonPerformance","horizonPerformanceStatus","auroraAppSearch","auroraLauncher"]:
    if id not in pages["index.html"].ids: errors.append("Missing control "+id)
assert not errors, "\n".join(errors)
print(f"Checked {len(catalog)} launcher entries and main/console local assets. Static checks only.")
