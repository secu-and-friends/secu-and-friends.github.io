from pathlib import Path
from urllib.parse import quote
import shutil, json, re, unicodedata, hashlib, subprocess, os
from PIL import Image, ImageOps
ROOT = Path(__file__).resolve().parent
OUT = ROOT / "_site"
SOURCE = ROOT / "images"
CHARACTERS = [
 ("1. 시큐Secu","시큐","SECU"), ("2. 리티Rity","리티","RITY"),
 ("3. 오엠O.M","오엠","O.M"), ("3.1 오프O.F","오프","O.F"),
 ("4. 엠디M.D","엠디","M.D"), ("5. 레이Ray","레이","RAY"),
 ("6. 이티E.T","이티","E.T"), ("7. 아이첵I-check","아이첵","I-CHECK"),
 ("8. 팬스fence 베리barry","팬스 & 베리","FENCE & BARRY"), ("9. 구니Gunee","구니","GUNEE"),
 ("10. 세이프Safe","세이프","SAFE"),
]
GROUP_CHARACTER = ("50. 단체이미지", "단체", "FRIENDS")
LABELS = {"어":"어?", "감동이야":"감동이야", "궁금":"궁금", "퇴근이다":"퇴근이다!", "흥":"흥!"}
ORDER = {"감동이야":0,"궁금":1,"어?":2,"퇴근이다!":3,"흥!":4}
def url(p):
 return quote(p.as_posix(),safe="/")
def label_for(name,group=False):
 stem=Path(name).stem
 parts=stem.split("_")
 if len(parts)>1:
  if parts[0:2] == ["Fence","Barry"] or (group and [p.casefold() for p in parts[:2]]==["secu","friends"]): parts=parts[2:]
  else: parts=parts[1:]
  if parts and re.fullmatch(r"\d+",parts[-1]): parts.pop()
  if parts: stem=" ".join(parts)
 return LABELS.get(stem,stem)
def export_image(path,dest):
 # Preserve the actual artwork and original aspect ratio; only scale for mobile delivery.
 with Image.open(path) as im:
  original_size=im.size
  im=ImageOps.exif_transpose(im)
  im=im.convert("RGBA" if "A" in im.getbands() or "transparency" in im.info else "RGB")
  im.thumbnail((960,960),Image.Resampling.LANCZOS)
  # For the existing small PNGs, keep bytes exactly as supplied.
  if path.suffix.lower()==".png" and im.size==original_size and path.stat().st_size<=650000:
   shutil.copyfile(path,dest)
  else:
   im.save(dest,"PNG",optimize=True)
   while dest.stat().st_size>650000 and max(im.size)>480:
    im.thumbnail((max(480,int(max(im.size)*.82)),)*2,Image.Resampling.LANCZOS)
    im.save(dest,"PNG",optimize=True)
  return im.size

STATIC_EXT = {".png", ".jpg", ".jpeg", ".webp"}
IMAGE_EXT = STATIC_EXT | {".gif"}
def natural_key(path):
 return tuple((1,int(x)) if x.isdigit() else (0,x.casefold()) for x in re.split(r"(\d+)",str(path)))
def special_upload_order(paths):
 # GitHub Pages checkout is shallow by default. Obtain history only when needed.
 # Git first-parent order follows published main-branch commits, not filenames or mtime.
 fallback=sorted(paths,key=natural_key)
 if not paths: return fallback
 def git(*args):
  return subprocess.check_output(["git","-C",str(ROOT),*args],stderr=subprocess.PIPE)
 try:
  repo=Path(os.fsdecode(git("rev-parse","--show-toplevel").strip())).resolve()
 except (OSError,subprocess.CalledProcessError):
  if os.environ.get("GITHUB_ACTIONS")=="true": raise
  return fallback
 if repo!=ROOT:
  if os.environ.get("GITHUB_ACTIONS")=="true": raise RuntimeError("Unexpected Git checkout root")
  return fallback
 if git("rev-parse","--is-shallow-repository").strip()==b"true":
  if os.environ.get("GITHUB_ACTIONS")=="true":
   # The checked-out repository already has read access via actions/checkout.
   subprocess.run(["git","-C",str(ROOT),"fetch","--unshallow","--no-tags","origin"],check=True)
  else:
   print("WARNING: Shallow history; local SPECIAL order falls back to filenames.")
   return fallback
 events=git("log","--first-parent","--diff-merges=first-parent","--reverse","--format=",
            "--name-only","-z","--diff-filter=A","--no-renames","--","images/SPECIAL/")
 # An unchanged path retains its original slot; deleted/re-added paths get a new slot.
 order={os.fsdecode(name):i for i,name in enumerate(events.split(b"\0")) if name}
 return sorted(fallback,key=lambda p:(order.get(p.relative_to(ROOT).as_posix(),len(events)),natural_key(p)))

def gif_forever(src,dest):
 # Parse GIF blocks to change only animation loop metadata, without altering frames.
 data=bytearray(src.read_bytes())
 if data[:6] not in (b"GIF87a",b"GIF89a"): raise ValueError(f"Invalid GIF: {src}")
 pos=13+(3*2**((data[10]&7)+1) if data[10]&128 else 0)
 start=pos
 found=False
 def skip_blocks(p):
  while data[p]:
   p+=1+data[p]
  return p+1
 while pos<len(data):
  marker=data[pos]; pos+=1
  if marker==0x3b: break
  if marker==0x2c:
   packed=data[pos+8]; pos+=9
   if packed&128: pos+=3*2**((packed&7)+1)
   pos+=1
   pos=skip_blocks(pos)
  elif marker==0x21:
   label=data[pos]; pos+=1
   if label==0xff and data[pos]==11 and bytes(data[pos+1:pos+12]) in (b"NETSCAPE2.0",b"ANIMEXTS1.0"):
    q=pos+12
    if data[q]==3 and data[q+1]==1:
     data[q+2:q+4]=b"\x00\x00"
     found=True
   pos=skip_blocks(pos)
  else: raise ValueError(f"Unknown GIF block in {src}")
 if not found:
  data[0:6]=b"GIF89a"
  data[start:start]=b"\x21\xff\x0bNETSCAPE2.0\x03\x01\x00\x00\x00"
 dest.write_bytes(data)
def export_asset(src,dest,main=False):
 dest.parent.mkdir(parents=True,exist_ok=True)
 if src.suffix.lower()==".gif":
  with Image.open(src) as im: size=im.size
  if main: gif_forever(src,dest)
  else: shutil.copyfile(src,dest)
  return size
 return export_image(src,dest)
def sha256_file(path):
 digest=hashlib.sha256()
 with path.open("rb") as f:
  for part in iter(lambda:f.read(1024*1024),b""):
   digest.update(part)
 return digest.hexdigest()

def git_blob_sha(path):
 # Same identity as a Git blob: verify that a published thumbnail matches the repository source.
 digest=hashlib.sha1()
 digest.update(f"blob {path.stat().st_size}\0".encode("ascii"))
 with path.open("rb") as f:
  for part in iter(lambda:f.read(1024*1024),b""):
   digest.update(part)
 return digest.hexdigest()

def ios_original(path,dest):
 # The gallery, PC/Android links and manually selected ZIP downloads retain their existing optimized assets.
 # Only single-image iOS save/share uses these byte-preserved PNG/GIF originals.
 original=path.suffix.lower() in {".png",".gif"}
 source=path if original else dest
 digest=sha256_file(source)
 served=dest
 if original and (source.name!=dest.name or source.stat().st_size!=dest.stat().st_size or digest!=sha256_file(dest)):
  # Content-addressed path avoids stale browser/CDN files without changing the source name.
  served=OUT/"originals"/digest[:24]/source.name
  served.parent.mkdir(parents=True,exist_ok=True)
  if not served.exists(): shutil.copyfile(source,served)
  if sha256_file(served)!=digest: raise ValueError(f"Original file integrity error: {source}")
 with Image.open(source) as im:
  width,height=im.size
  if im.format not in {"PNG","GIF"}: raise ValueError(f"Invalid PNG/GIF original: {source}")
  mime="image/gif" if im.format=="GIF" else "image/png"
 return {"url":url(served.relative_to(OUT))+"?v="+digest[:24],"filename":source.name,
         "mime":mime,"size":source.stat().st_size,"width":width,"height":height,
         "sha256":digest,"source_original":original}

def add_item(path,folder,ko,en,index,i,category):
 ext=".gif" if path.suffix.lower()==".gif" else ".png"
 dest=OUT/"media"/folder/(path.stem+ext)
 if dest.exists(): raise ValueError(f"Duplicate file name: {path}")
 w,h=export_asset(path,dest)
 # The URL must not refer to a different image after insertion or deletion.
 # Fingerprint the actual rendered thumbnail bytes, independent of item order.
 from io import BytesIO
 with Image.open(dest) as im:
  im=im.convert("RGBA" if "A" in im.getbands() or "transparency" in im.info else "RGB")
  im.thumbnail((320,480),Image.Resampling.LANCZOS)
  buffer=BytesIO()
  im.save(buffer,"WEBP",quality=85,method=4)
 thumb_bytes=buffer.getvalue()
 thumb=OUT/"thumbs"/str(index)/(hashlib.sha256(thumb_bytes).hexdigest()+".webp")
 thumb.parent.mkdir(parents=True,exist_ok=True)
 if not thumb.exists(): thumb.write_bytes(thumb_bytes)
 asset_url=url(dest.relative_to(OUT))+"?v="+sha256_file(dest)[:24]
 return {"id":f"{index}-{i}","source_path":"images/"+path.relative_to(SOURCE).as_posix(),"source_git_sha":git_blob_sha(path),"source_sha256":sha256_file(path),"like_key":unicodedata.normalize("NFC",path.relative_to(SOURCE).as_posix()),"group":str(index),"character":ko,"english":en,"label":label_for(path.name,group=folder==GROUP_CHARACTER[0]) if category!="SPECIAL" else path.stem.replace("_"," "),"folder":folder,"filename":dest.name,"url":asset_url,"thumb":url(thumb.relative_to(OUT)),"relative_path":dest.relative_to(OUT).as_posix(),"width":w,"height":h,"size":dest.stat().st_size,"category":category,"format":"GIF" if ext==".gif" else "PNG","ios_original":ios_original(path,dest)}
if OUT.exists(): shutil.rmtree(OUT)
shutil.copytree(ROOT/"site",OUT)
categories={name:{"groups":[],"items":[]} for name in ("IMAGE","GIF","SPECIAL")}
known={folder for folder,_,_ in CHARACTERS}|{GROUP_CHARACTER[0]}
extras=[(p.name,p.name,"") for p in sorted(SOURCE.iterdir(),key=natural_key) if p.is_dir() and p.name not in known and p.name.upper() not in {"MAIN","SPECIAL","TITLE"}] if SOURCE.exists() else []
# An independent, stable group ID avoids changing existing character IDs or
# paths when the team gallery is added.
gallery_characters=[(index,*entry) for index,entry in enumerate(CHARACTERS+extras,1)]
gallery_characters.append(("friends",*GROUP_CHARACTER))
for index,folder,ko,en in gallery_characters:
 directory=SOURCE/folder
 if not directory.is_dir(): continue
 by_category={"IMAGE":[],"GIF":[]}
 for i,path in enumerate(sorted(directory.iterdir(),key=lambda p:p.name),1):
  if not path.is_file() or path.suffix.lower() not in IMAGE_EXT: continue
  cat="GIF" if path.suffix.lower()==".gif" else "IMAGE"
  by_category[cat].append(add_item(path,folder,ko,en,index,i,cat))
 for cat,items in by_category.items():
  if not items: continue
  items.sort(key=lambda x:(ORDER.get(x["label"],99),x["label"],x["filename"]))
  categories[cat]["groups"].append({"id":str(index),"name":ko,"english":en,"folder":folder,"thumb":items[0]["thumb"],"count":len(items)})
  categories[cat]["items"].extend(items)
special=SOURCE/"SPECIAL"
if special.is_dir():
 special_paths=[p for p in special.rglob("*") if p.is_file() and p.suffix.lower() in IMAGE_EXT]
 for i,path in enumerate(special_upload_order(special_paths),1):
  folder=path.parent.relative_to(SOURCE).as_posix()
  categories["SPECIAL"]["items"].append(add_item(path,folder,"스페셜","SPECIAL","special",i,"SPECIAL"))
main=[]
main_folder=SOURCE/"MAIN"
if main_folder.is_dir():
 paths=sorted((p for p in main_folder.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXT),key=natural_key)
 for i,path in enumerate(paths[:3],1):
  dest=OUT/"hero"/(f"{i}"+(".gif" if path.suffix.lower()==".gif" else ".png"))
  w,h=export_asset(path,dest,main=True)
  # Fingerprint the delivered bytes so a different image never reuses a cached hero URL.
  fingerprinted=dest.with_name(f"{i}-{sha256_file(dest)[:24]}{dest.suffix}")
  dest.rename(fingerprinted)
  main.append({"url":url(fingerprinted.relative_to(OUT)),"width":w,"height":h,"alt":path.stem,"source_key":unicodedata.normalize("NFC",path.relative_to(SOURCE).as_posix()),"source_sha256":sha256_file(path)})
# TITLE is a separate catalogue; preserve PNG artwork byte-for-byte.
titles=[]
title_folder=SOURCE/"TITLE"
if title_folder.is_dir():
 (OUT/"titles").mkdir()
 for path in sorted(title_folder.iterdir(),key=natural_key):
  match=re.fullmatch(r"(0[1-5]|S(?:0[1-9]|[1-9][0-9]))_(.+)\.png",path.name,re.I)
  if not path.is_file() or not match: continue
  ident=match[1].upper()
  if any(t["id"]==ident for t in titles): raise ValueError(f"Duplicate title ID: {ident}")
  with Image.open(path) as im:
   if im.format!="PNG": raise ValueError(f"Not a PNG: {path}")
   w,h=im.size
  digest=hashlib.sha256(path.read_bytes()).hexdigest()[:12]
  dest=OUT/"titles"/f"{ident}-{digest}.png"
  shutil.copyfile(path,dest)
  titles.append({"id":ident,"name":match[2],"seasonal":ident.startswith("S"),"url":url(dest.relative_to(OUT)),"width":w,"height":h})
(OUT/"title-catalog.json").write_text(json.dumps({"titles":titles},ensure_ascii=False),encoding="utf-8")
all_items=[]
for cat,data in categories.items():
 all_items.extend(data["items"])
keys=[item["like_key"] for item in all_items]
if len(keys)!=len(set(keys)):
 raise ValueError("Duplicate image like key after Unicode normalization")
if any(len(key)>512 for key in keys):
 raise ValueError("Image path must be 512 characters or less")
notice_path=ROOT/"NOTICE"/"Notice.txt"
notice=""
if notice_path.is_file():
 raw=notice_path.read_bytes()
 notice=raw.decode("utf-16" if raw.startswith((b"\xff\xfe",b"\xfe\xff")) else "utf-8-sig")
manifest={"source_hash_version":1,"source_git_hash_version":1,"group_gallery_version":1,"main_source_hash_version":1,"categories":categories,"groups":categories["IMAGE"]["groups"],"items":all_items,"main":main,"notice":notice}
(OUT/"manifest.json").write_text(json.dumps(manifest,ensure_ascii=False),encoding="utf-8")
print(f"Built {len(all_items)} images: "+", ".join(f"{cat} {len(data['items'])}" for cat,data in categories.items())+f"; main {len(main)}.")
