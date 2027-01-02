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
catalog_block=re.search(r"const catalog=\[(.*?)\];",ui,re.S)
assert catalog_block, "Launcher catalog was not found"
assert ",," not in catalog_block.group(1), "Launcher catalog contains an empty slot"
catalog=re.findall(r"\['([a-z][a-z-]*)','[^']*','[^']*','(?:Communication|Personal|Entertainment|Account|System)','([^']+)','([^']+)'\]",catalog_block.group(1))
assert len(catalog)==36, f"Expected 36 active launcher entries, got {len(catalog)}"
assert any(id=="dev" and kind=="admin" and target=="dev.html" for id,kind,target in catalog), "Nova Dev Center launcher entry is missing"
assert any(id=="admin" and kind=="admin" and target=="admin.html" for id,kind,target in catalog), "Admin Control Center launcher entry is missing"
for id,kind,target in catalog:
    if not re.search(rf"""['"]{re.escape(id)}['"]:""",ui): errors.append("Missing icon: "+id)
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

# Decode all candidate PNGs, not just file signatures, and preserve PWA identity.
import struct, zlib, json
for name, size in [('genesis-180.png',180),('genesis-192.png',192),('genesis-512.png',512),('genesis-badge.png',96)]:
    raw=(root/name).read_bytes(); assert raw[:8]==b'\x89PNG\r\n\x1a\n',name
    i=8; chunks={}; idat=[]
    while i<len(raw):
        n=struct.unpack('>I',raw[i:i+4])[0]; typ=raw[i+4:i+8]; d=raw[i+8:i+8+n]; assert zlib.crc32(typ+d)==struct.unpack('>I',raw[i+8+n:i+12+n])[0],name
        chunks[typ]=d
        if typ==b'IDAT': idat.append(d)
        i+=12+n
    assert struct.unpack('>II',chunks[b'IHDR'][:8])==(size,size),name
    pixels=zlib.decompress(b''.join(idat)); assert len(pixels)==size*(size+1),name
    assert len(set(pixels))>1,name
manifest=json.loads((root/'manifest.webmanifest').read_text())
assert all(manifest[k]=='./' for k in ['id','start_url','scope'])
assert any('maskable' in x.get('purpose','').split() for x in manifest['icons'])
assert all((root/urlsplit(x['src']).path).exists() for x in manifest['icons'])
print('Genesis PNG assets decode and PWA identity preserved.')


# Nova connection engine: bounded retries, duplicate-safe message writes and adaptive calls.
nova_engine=(root/"pack-nova-engine.js").read_text(encoding="utf-8")
messages=(root/"extras.js").read_text(encoding="utf-8")
realtime=(root/"app.js").read_text(encoding="utf-8")
calls=(root/"pack-call-stability.js").read_text(encoding="utf-8")
assert any(urlsplit(ref).path == "pack-nova-engine.js" for ref in pages["index.html"].refs), "Nova reliability engine is not loaded by the main app"
for token in ["connectionInfo", "isTransient", "async function retry", "setRealtime", "healthSnapshot", "reportIssue", "MAX_HEALTH_EVENTS"]:
    assert token in nova_engine, f"Nova network helper missing: {token}"
for token in ["id:messageId", "eq('id',messageId).maybeSingle()", "Nova is retrying your message", "upsert:false"]:
    assert token in messages, f"Duplicate-safe message delivery missing: {token}"
for token in ["packScheduleRealtimeRepair", "packRealtimeRepairAttempts", "setRealtime('live')", "TIMED_OUT"]:
    assert token in realtime, f"Realtime self-repair missing: {token}"
for token in ["stableAudioBitrate", "stableNetworkTier", "attempts>=6", "packTurnPrefetch()", "voice prioritized"]:
    assert token in calls, f"Adaptive call reliability missing: {token}"
print("Nova messaging retries, realtime repair and adaptive call checks passed.")
