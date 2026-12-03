import json, time, urllib.request
B="https://api.luchtmeetnet.nl/open_api"
def get(u):
    for i in range(4):
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":"knmi-weer personal (catalog build)"}),timeout=20))
        except Exception as e:
            time.sleep(2*(i+1))
    raise SystemExit("fail "+u)
nums=[]
p=1
while True:
    d=get(f"{B}/stations?page={p}")
    nums+= [(x["number"],x["location"]) for x in d["data"]]
    if d["pagination"]["next_page"]==d["pagination"]["current_page"] or p>=d["pagination"]["last_page"]: break
    p+=1
print(len(nums),"stations")
out=[]
for n,loc in nums:
    d=get(f"{B}/stations/{n}")["data"]
    c=d.get("geometry",{}).get("coordinates")
    out.append({"id":n,"name":loc,"municipality":d.get("municipality"),"type":d.get("type"),"lon":c[0] if c else None,"lat":c[1] if c else None,"components":d.get("components") or []})
    time.sleep(0.4)
json.dump(out,open("stations-raw.json","w"),ensure_ascii=False)
print("done",len(out))
