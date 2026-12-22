from pathlib import Path
from urllib.parse import quote
import shutil, json, re, zipfile, unicodedata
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
LABELS = {"어":"어?", "감동이야":"감동이야", "궁금":"궁금", "퇴근이다":"퇴근이다!", "흥":"흥!"}
ORDER = {"감동이야":0,"궁금":1,"어?":2,"퇴근이다!":3,"흥!":4}
def url(p):
 return quote(p.as_posix(),safe="/")
def label_for(name):
 stem=Path(name).stem
 parts=stem.split("_")
 if len(parts)>1:
  if parts[0:2] == ["Fence","Barry"]: parts=parts[2:]
  else: parts=parts[1:]
  if parts and re.fullmatch(r"\d+",parts[-1]): parts.pop()
  if parts: stem=" ".join(parts)
 return LABELS.get(stem,stem)
def zip_for(items, dest):
 with zipfile.ZipFile(dest,"w",zipfile.ZIP_DEFLATED,compresslevel=5) as z:
  for item in items:
   z.write(OUT / item["relative_path"], "SECU & FRIENDS/"+item["folder"]+"/"+item["filename"])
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
if OUT.exists(): shutil.rmtree(OUT)
shutil.copytree(ROOT/"site",OUT)
(OUT/"downloads").mkdir()
groups=[]; all_items=[]
known={folder for folder,_,_ in CHARACTERS}
extra=[(p.name,p.name,"") for p in sorted(SOURCE.iterdir()) if p.is_dir() and p.name not in known]
for index,(folder,ko,en) in enumerate(CHARACTERS+extra,1):
 directory=SOURCE/folder
 if not directory.exists(): continue
 items=[]
 for i,path in enumerate(sorted(directory.iterdir(),key=lambda p:p.name),1):
  if not path.is_file() or path.suffix.lower() not in {".png",".jpg",".jpeg",".webp"}: continue
  dest=OUT/"media"/folder/(path.stem+".png")
  if dest.exists(): raise ValueError(f"Duplicate file name: {path}")
  dest.parent.mkdir(parents=True,exist_ok=True)
  w,h=export_image(path,dest)
  thumb=OUT/"thumbs"/f"{index:02d}"/f"{i:04d}.webp"
  thumb.parent.mkdir(parents=True,exist_ok=True)
  with Image.open(dest) as im:
   im.thumbnail((320,480),Image.Resampling.LANCZOS)
   im.save(thumb,"WEBP",quality=85,method=4)
  item={"id":f"{index}-{i}","group":str(index),"character":ko,"english":en,"label":label_for(path.name),"folder":folder,"filename":dest.name,"url":url(dest.relative_to(OUT)),"thumb":url(thumb.relative_to(OUT)),"relative_path":dest.relative_to(OUT).as_posix(),"width":w,"height":h,"size":dest.stat().st_size}
  items.append(item)
 if not items: continue
 items.sort(key=lambda x:(ORDER.get(x["label"],99),x["label"],x["filename"]))
 zipname=f"character-{index:02d}.zip"
 zip_for(items,OUT/"downloads"/zipname)
 groups.append({"id":str(index),"name":ko,"english":en,"folder":folder,"thumb":items[0]["thumb"],"count":len(items),"zip":"downloads/"+zipname})
 all_items.extend(items)
zip_for(all_items,OUT/"downloads"/"SECU-and-FRIENDS.zip")
manifest={"groups":groups,"items":all_items,"allZip":"downloads/SECU-and-FRIENDS.zip"}
(OUT/"manifest.json").write_text(json.dumps(manifest,ensure_ascii=False),encoding="utf-8")
print(f"Built {len(all_items)} images, {len(groups)} character folders.")
