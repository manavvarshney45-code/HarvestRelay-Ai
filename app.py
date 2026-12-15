"""HarvestRelay AI — local full-stack hackathon prototype."""
import os, re, hmac, hashlib, secrets, sqlite3, csv, io
from datetime import datetime, timedelta, timezone
from contextlib import contextmanager
from pathlib import Path
from typing import Literal
from fastapi import FastAPI, HTTPException, Request, Response, Depends
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parent
DB = Path(os.environ.get("HARVEST_DB", ROOT / "data" / "harvestrelay.db"))
DEMO = os.getenv("HARVEST_DEMO", "1") == "1"
app = FastAPI(title="HarvestRelay AI", version="1.0.0")
app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")
CROPS = ["Tomatoes","Potatoes","Onions","Carrots","Cauliflower","Mangoes","Bananas","Guavas","Spinach","Other"]
PASSWORD = "Harvest2026!"

def now(): return datetime.now(timezone.utc)
def stamp(d=None): return (d or now()).isoformat(timespec="seconds")
def hours_left(deadline): return (datetime.fromisoformat(deadline)-now()).total_seconds()/3600
def fail(status, message): raise HTTPException(status_code=status, detail=message)
def password_hash(password, salt=None):
    salt=salt or secrets.token_hex(16)
    digest=hashlib.pbkdf2_hmac("sha256",password.encode(),bytes.fromhex(salt),180000).hex()
    return salt+":"+digest
def verify(password, stored):
    return hmac.compare_digest(password_hash(password,stored.split(":")[0]),stored)
@contextmanager
def db(write=False):
    c=sqlite3.connect(DB,timeout=10)
    c.row_factory=sqlite3.Row
    c.execute("PRAGMA foreign_keys=ON")
    try:
        if write: c.execute("BEGIN IMMEDIATE")
        yield c
        if write: c.commit()
    except Exception:
        if write:c.rollback()
        raise
    finally:c.close()
def rows(c,q,args=()): return [dict(r) for r in c.execute(q,args).fetchall()]
def one(c,q,args=()):
    r=c.execute(q,args).fetchone()
    return dict(r) if r else None
def event(c,uid,text,kind="info",lot_id=None,buyer_id=None):
    c.execute("INSERT INTO activity(user_id,message,kind,lot_id,buyer_id,created_at) VALUES(?,?,?,?,?,?)",(uid,text,kind,lot_id,buyer_id,stamp()))

def init():
    DB.parent.mkdir(parents=True,exist_ok=True)
    with db(True) as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,password TEXT NOT NULL,role TEXT CHECK(role IN ('farmer','buyer','fpo')),location TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id INTEGER REFERENCES users(id),expires_at TEXT);
        CREATE TABLE IF NOT EXISTS lots(id INTEGER PRIMARY KEY,farmer_id INTEGER REFERENCES users(id),crop TEXT,quantity REAL CHECK(quantity>0),location TEXT,deadline TEXT,notes TEXT,cancelled INTEGER DEFAULT 0,created_at TEXT);
        CREATE TABLE IF NOT EXISTS demands(id INTEGER PRIMARY KEY,buyer_id INTEGER REFERENCES users(id),crop TEXT,capacity REAL CHECK(capacity>0),remaining REAL CHECK(remaining>=0),price REAL CHECK(price>0),distance REAL CHECK(distance>=0),eta REAL CHECK(eta>0),destination TEXT,quality TEXT,active INTEGER DEFAULT 1,created_at TEXT);
        CREATE TABLE IF NOT EXISTS runs(id INTEGER PRIMARY KEY,location TEXT,status TEXT DEFAULT 'scheduled',created_by INTEGER REFERENCES users(id),created_at TEXT);
        CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY,lot_id INTEGER REFERENCES lots(id),demand_id INTEGER REFERENCES demands(id),buyer_id INTEGER REFERENCES users(id),kg REAL CHECK(kg>0),price REAL,fee REAL,score REAL,status TEXT DEFAULT 'pending',run_id INTEGER REFERENCES runs(id),actual_kg REAL,inspection TEXT,receipt TEXT,created_at TEXT,delivered_at TEXT);
        CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY,user_id INTEGER REFERENCES users(id),message TEXT,kind TEXT,lot_id INTEGER REFERENCES lots(id),buyer_id INTEGER REFERENCES users(id),created_at TEXT);
        CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT);
        """)
        if not DEMO:
            email=os.getenv("HARVEST_ADMIN_EMAIL","").strip().lower()
            pw=os.getenv("HARVEST_ADMIN_PASSWORD","")
            if email and len(pw)>=10 and not one(c,"SELECT id FROM users WHERE email=?",(email,)):
                c.execute("INSERT INTO users(name,email,password,role,location) VALUES(?,?,?,?,?)",("FPO Administrator",email,password_hash(pw),"fpo","Collection point"))
            return
        if one(c,"SELECT value FROM settings WHERE key='seeded'"):return
        seeds=[("Anita Devi","farmer","farmer","Village A"),("Green Basket Retail","buyer","buyer","Aligarh Retail Hub"),("FreshPure Foods","processor","buyer","Processing Centre"),("Village Cooperative","fpo","fpo","Village A"),("Sunrise Produce","sunrise","buyer","District Market")]
        ids=[]
        for name,email,role,loc in seeds:
            email+="@harvestrelay.in"
            c.execute("INSERT OR IGNORE INTO users(name,email,password,role,location) VALUES(?,?,?,?,?)",(name,email,password_hash(PASSWORD),role,loc))
            ids.append(one(c,"SELECT id FROM users WHERE email=?",(email,))["id"])
        farmer,retailer,processor,fpo,sunrise=ids
        lids=[]
        for crop,qty,hrs,note in [("Tomatoes",120,6,"Ripe tomatoes; manual grading required."),("Potatoes",160,24,"Harvested this morning; bagged."),("Onions",80,-20,"Sample completed delivery.")]:
            lids.append(c.execute("INSERT INTO lots(farmer_id,crop,quantity,location,deadline,notes,created_at) VALUES(?,?,?,?,?,?,?)",(farmer,crop,qty,"Village A",stamp(now()+timedelta(hours=hrs)),note,stamp(now()-timedelta(hours=1 if hrs>0 else 30)))).lastrowid)
        seed_demands=[(retailer,"Tomatoes",80,80,14,4,1.5,"Aligarh Retail Hub","Retail grade"),(processor,"Tomatoes",100,100,8,8,2,"Processing Centre","Processing grade"),(sunrise,"Tomatoes",150,150,12,35,9,"District Market","Retail grade"),(retailer,"Potatoes",100,100,18,4,1.5,"Aligarh Retail Hub","Retail grade"),(sunrise,"Potatoes",120,120,16,12,3,"District Market","Retail grade"),(processor,"Onions",200,120,12,8,2,"Processing Centre","Processing grade"),(retailer,"Mangoes",100,100,32,4,1.5,"Aligarh Retail Hub","Retail grade"),(sunrise,"Carrots",120,120,15,12,3,"District Market","Retail grade")]
        dids=[]
        for d in seed_demands:
            dids.append(c.execute("INSERT INTO demands(buyer_id,crop,capacity,remaining,price,distance,eta,destination,quality,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)",(*d,stamp())).lastrowid)
        rid=c.execute("INSERT INTO runs(location,status,created_by,created_at) VALUES(?,?,?,?)",("Village A","completed",fpo,stamp(now()-timedelta(days=1)))).lastrowid
        c.execute("INSERT INTO orders(lot_id,demand_id,buyer_id,kg,price,fee,score,status,run_id,actual_kg,inspection,receipt,created_at,delivered_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",(lids[-1],dids[5],processor,80,12,133.33,.89,"delivered",rid,80,"Manual grade accepted","HR-RCP-SAMPLE",stamp(now()-timedelta(days=1)),stamp(now()-timedelta(hours=22))))
        event(c,fpo,"Sample delivery confirmed: 80 kg onions.","success",lids[-1],processor)
        event(c,farmer,"New lot listed: 120 kg tomatoes.","info",lids[0])
        event(c,retailer,"Retail tomato demand registered: 80 kg.","info",None,retailer)
        c.execute("INSERT INTO settings VALUES('seeded','1')")
init()

class Login(BaseModel):
    email:str=Field(min_length=3,max_length=150)
    password:str=Field(min_length=1,max_length=200)
class Register(BaseModel):
    name:str=Field(min_length=2,max_length=90)
    email:str=Field(min_length=3,max_length=150)
    password:str=Field(min_length=8,max_length=200)
    role:Literal["farmer","buyer"]
    location:str=Field(min_length=2,max_length=90)
class LotInput(BaseModel):
    crop:str=Field(min_length=2,max_length=50)
    quantity:float=Field(ge=.01,le=100000)
    location:str=Field(min_length=2,max_length=90)
    hours:float=Field(gt=0,le=168)
    notes:str=Field(default="",max_length=500)
class DemandInput(BaseModel):
    crop:str=Field(min_length=2,max_length=50)
    capacity:float=Field(ge=.01,le=100000)
    price:float=Field(ge=.01,le=100000)
    distance:float=Field(ge=0,le=2000)
    eta:float=Field(gt=0,le=168)
    destination:str=Field(min_length=2,max_length=90)
    quality:str=Field(min_length=2,max_length=90)
class ParseInput(BaseModel):
    text:str=Field(min_length=1,max_length=1000)
class MatchConfirm(BaseModel):
    demand_ids:list[int]|None=None
class Decision(BaseModel):
    action:Literal["accept","reject","cancel"]
class RunInput(BaseModel):
    order_ids:list[int]=Field(min_length=1,max_length=100)
class Inspection(BaseModel):
    passed:bool
    notes:str=Field(min_length=3,max_length=250)
class Delivery(BaseModel):
    actual_kg:float=Field(ge=.01,le=100000)
    notes:str=Field(default="",max_length=250)
def public(u):return {k:u[k] for k in ("id","name","email","role","location")}
def session(c,response,u):
    token=secrets.token_urlsafe(32)
    c.execute("DELETE FROM sessions WHERE expires_at < ?",(stamp(),))
    c.execute("INSERT INTO sessions VALUES(?,?,?)",(hashlib.sha256(token.encode()).hexdigest(),u["id"],stamp(now()+timedelta(hours=24))))
    response.set_cookie("harvest_session",token,max_age=86400,httponly=True,samesite="strict",secure=os.getenv("HARVEST_HTTPS")=="1",path="/")
def user(request:Request):
    token=request.cookies.get("harvest_session","")
    if not token:fail(401,"Please sign in.")
    with db() as c:
        u=one(c,"SELECT u.* FROM users u JOIN sessions s ON u.id=s.user_id WHERE s.token=? AND s.expires_at>?",(hashlib.sha256(token.encode()).hexdigest(),stamp()))
    if not u:fail(401,"Session expired. Please sign in.")
    return u
def role(u,*roles):
    if u["role"] not in roles:fail(403,"Your account cannot perform this action.")
def cropname(crop):return next((x for x in CROPS if x.lower()==crop.strip().lower()),crop.strip().title())
@app.get("/")
def home():return FileResponse(ROOT/"static"/"index.html")
@app.get("/api/config")
def config():return {"demo":DEMO,"crops":CROPS,"version":"1.0"}
@app.get("/api/health")
def health():return {"status":"ok"}
@app.post("/api/login")
def login(body:Login,response:Response):
    with db(True) as c:
        u=one(c,"SELECT * FROM users WHERE email=?",(body.email.strip().lower(),))
        if not u or not verify(body.password,u["password"]):fail(401,"Incorrect email or password.")
        session(c,response,u)
        return public(u)
@app.post("/api/register")
def register(body:Register,response:Response):
    email=body.email.strip().lower()
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+",email):fail(422,"Enter a valid email.")
    if not body.name.strip() or not body.location.strip():fail(422,"Name and location are required.")
    with db(True) as c:
        if one(c,"SELECT id FROM users WHERE email=?",(email,)):fail(409,"Email is already registered.")
        uid=c.execute("INSERT INTO users(name,email,password,role,location) VALUES(?,?,?,?,?)",(body.name.strip(),email,password_hash(body.password),body.role,body.location.strip())).lastrowid
        u=one(c,"SELECT * FROM users WHERE id=?",(uid,))
        event(c,uid,"Account created.")
        session(c,response,u)
        return public(u)
@app.post("/api/logout")
def logout(request:Request,response:Response):
    token=request.cookies.get("harvest_session")
    if token:
        with db(True) as c:c.execute("DELETE FROM sessions WHERE token=?",(hashlib.sha256(token.encode()).hexdigest(),))
    response.delete_cookie("harvest_session",path="/")
    return {"ok":True}
@app.get("/api/me")
def me(u=Depends(user)):return public(u)

LOT_SQL="""SELECT l.*,u.name farmer,
 COALESCE(SUM(CASE WHEN o.status IN ('pending','accepted','scheduled','picked_up') THEN o.kg WHEN o.status='delivered' THEN o.actual_kg ELSE 0 END),0) committed,
 COALESCE(SUM(CASE WHEN o.status='delivered' THEN o.actual_kg ELSE 0 END),0) delivered,
 COALESCE(SUM(CASE WHEN o.status='delivered' THEN o.actual_kg*o.price-o.fee ELSE 0 END),0) net
 FROM lots l JOIN users u ON u.id=l.farmer_id LEFT JOIN orders o ON o.lot_id=l.id"""
ORDER_SQL="""SELECT o.*,l.crop,l.location,l.deadline,l.farmer_id,fu.name farmer,bu.name buyer,d.destination,d.distance,d.eta,d.quality
 FROM orders o JOIN lots l ON l.id=o.lot_id JOIN users fu ON fu.id=l.farmer_id JOIN users bu ON bu.id=o.buyer_id JOIN demands d ON d.id=o.demand_id"""
DEMAND_SQL="SELECT d.*,u.name buyer FROM demands d JOIN users u ON d.buyer_id=u.id"
def annotate(l):
    l["remaining"]=round(max(0,l["quantity"]-l["committed"]),2)
    l["hours_left"]=round(hours_left(l["deadline"]),2)
    l["status"]="cancelled" if l["cancelled"] else "delivered" if l["delivered"]>=l["quantity"]-.001 else "allocated" if l["committed"]>l["delivered"]+.001 else "expired" if l["hours_left"]<=0 else "partial" if l["delivered"]>0 else "open"
    return l
def get_lot(c,lid,u):
    l=one(c,LOT_SQL+" WHERE l.id=? GROUP BY l.id",(lid,))
    if not l:fail(404,"Lot not found.")
    if u["role"]=="farmer" and l["farmer_id"]!=u["id"]:fail(403,"This lot belongs to another farmer.")
    return annotate(l)
def get_order(c,oid):
    o=one(c,ORDER_SQL+" WHERE o.id=?",(oid,))
    if not o:fail(404,"Order not found.")
    return o
def restore(c,o,qty=None):
    c.execute("UPDATE demands SET remaining=MIN(capacity,ROUND(remaining+?,2)) WHERE id=?",(o["kg"] if qty is None else qty,o["demand_id"]))
def update_run(c,rid):
    if not rid:return
    st={x["status"] for x in rows(c,"SELECT status FROM orders WHERE run_id=?",(rid,))}
    status="completed" if st<={"delivered","rejected","cancelled"} else "in_transit" if "picked_up" in st or "delivered" in st else "scheduled"
    c.execute("UPDATE runs SET status=? WHERE id=?",(status,rid))
@app.get("/api/state")
def state(u=Depends(user)):
    uid=u["id"]
    with db() as c:
        if u["role"]=="farmer":
            lots=rows(c,LOT_SQL+" WHERE l.farmer_id=? GROUP BY l.id ORDER BY l.id DESC",(uid,))
            orders=rows(c,ORDER_SQL+" WHERE l.farmer_id=? ORDER BY o.id DESC",(uid,))
            demands=rows(c,DEMAND_SQL+" WHERE d.active=1 ORDER BY d.id")
            activity=rows(c,"SELECT * FROM activity WHERE user_id=? OR lot_id IN (SELECT id FROM lots WHERE farmer_id=?) ORDER BY id DESC LIMIT 30",(uid,uid))
        elif u["role"]=="buyer":
            lots=rows(c,LOT_SQL+" WHERE l.id IN (SELECT lot_id FROM orders WHERE buyer_id=?) GROUP BY l.id ORDER BY l.id DESC",(uid,))
            orders=rows(c,ORDER_SQL+" WHERE o.buyer_id=? ORDER BY o.id DESC",(uid,))
            demands=rows(c,DEMAND_SQL+" WHERE d.buyer_id=? ORDER BY d.id DESC",(uid,))
            activity=rows(c,"SELECT * FROM activity WHERE user_id=? OR buyer_id=? ORDER BY id DESC LIMIT 30",(uid,uid))
        else:
            lots=rows(c,LOT_SQL+" GROUP BY l.id ORDER BY l.id DESC")
            orders=rows(c,ORDER_SQL+" ORDER BY o.id DESC")
            demands=rows(c,DEMAND_SQL+" ORDER BY d.id DESC")
            activity=rows(c,"SELECT * FROM activity ORDER BY id DESC LIMIT 30")
        runs=[r for r in rows(c,"SELECT * FROM runs ORDER BY id DESC") if r["id"] in {o["run_id"] for o in orders}]
        lots=[annotate(l) for l in lots]
        delivered=[o for o in orders if o["status"]=="delivered"]
        eligible=(sum(o["kg"] for o in orders if o["status"] not in ("rejected","cancelled")) if u["role"]=="buyer" else sum(l["quantity"] for l in lots if not l["cancelled"]))
        kg=sum(o["actual_kg"] or 0 for o in delivered)
        gross=sum((o["actual_kg"] or 0)*o["price"] for o in delivered)
        fees=sum(o["fee"] for o in delivered)
        metrics={"listed_kg":round(eligible,2),"delivered_kg":round(kg,2),"recovery":round(100*kg/eligible,1) if eligible else 0,
         "net":round(gross-fees,2),"gross":round(gross,2),"active_lots":sum(l["status"] in ("open","allocated","partial") for l in lots),
         "active_orders":sum(o["status"] in ("pending","accepted","scheduled","picked_up") for o in orders),
         "available_demand":round(sum(d["remaining"] for d in demands if d["active"]),2),"delivered_orders":len(delivered)}
        return {"user":public(u),"lots":lots,"demands":demands,"orders":orders,"runs":runs,"activity":activity,"metrics":metrics,"demo":DEMO}
@app.post("/api/lots")
def create_lot(body:LotInput,u=Depends(user)):
    role(u,"farmer")
    with db(True) as c:
        lid=c.execute("INSERT INTO lots(farmer_id,crop,quantity,location,deadline,notes,created_at) VALUES(?,?,?,?,?,?,?)",(u["id"],cropname(body.crop),round(body.quantity,2),body.location.strip(),stamp(now()+timedelta(hours=body.hours)),body.notes.strip(),stamp())).lastrowid
        event(c,u["id"],f"Listed {body.quantity:g} kg {cropname(body.crop).lower()}.","info",lid)
        return get_lot(c,lid,u)
@app.post("/api/lots/{lid}/cancel")
def cancel_lot(lid:int,u=Depends(user)):
    role(u,"farmer")
    with db(True) as c:
        l=get_lot(c,lid,u)
        if l["committed"]>0:fail(409,"Cancel pending allocations first. Active or delivered lots cannot be cancelled.")
        c.execute("UPDATE lots SET cancelled=1 WHERE id=?",(lid,))
        event(c,u["id"],f"Lot HR-{lid:04} removed.","warning",lid)
        return {"ok":True}
@app.post("/api/intake/parse")
def parse_intake(body:ParseInput,u=Depends(user)):
    role(u,"farmer")
    text=body.text.lower().translate(str.maketrans("०१२३४५६७८९","0123456789"))
    terms={"Tomatoes":["tomato","टमाटर","tamatar"],"Potatoes":["potato","आलू","aloo"],"Onions":["onion","प्याज","प्याज़","pyaaz","pyaz"],"Carrots":["carrot","गाजर","gajar"],"Cauliflower":["cauliflower","गोभी","gobhi"],"Mangoes":["mango","आम","aam"],"Bananas":["banana","केला","kela"],"Guavas":["guava","अमरूद","amrood"],"Spinach":["spinach","पालक","palak"]}
    crop=next((c for c,words in terms.items() if any(re.search(r"(?<![\w])"+re.escape(w)+(r"(?:es|s)?" if w.isascii() else "")+r"(?![\w])",text) for w in words)),None)
    qty=re.search(r"(\d+(?:\.\d+)?)\s*(?:kg|kgs|kilograms?|kilo|किलो|किलोग्राम)",text)
    h=re.search(r"(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|घंटे|घंटा|ghante|ghanta)",text)
    m=re.search(r"(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|मिनट)",text)
    hours=float(h.group(1)) if h else float(m.group(1))/60 if m else None
    return {"crop":crop,"quantity":float(qty.group(1)) if qty else None,"hours":hours,"location":u["location"],"method":"local transcript field extraction","needs_review":True}
@app.post("/api/demands")
def create_demand(body:DemandInput,u=Depends(user)):
    role(u,"buyer")
    with db(True) as c:
        did=c.execute("INSERT INTO demands(buyer_id,crop,capacity,remaining,price,distance,eta,destination,quality,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)",(u["id"],cropname(body.crop),round(body.capacity,2),round(body.capacity,2),round(body.price,2),body.distance,body.eta,body.destination.strip(),body.quality.strip(),stamp())).lastrowid
        event(c,u["id"],f"New buyer demand: {body.capacity:g} kg {cropname(body.crop).lower()}.","info",None,u["id"])
        return {"id":did}
@app.post("/api/demands/{did}/toggle")
def toggle_demand(did:int,u=Depends(user)):
    role(u,"buyer")
    with db(True) as c:
        d=one(c,"SELECT * FROM demands WHERE id=? AND buyer_id=?",(did,u["id"]))
        if not d:fail(404,"Demand not found.")
        c.execute("UPDATE demands SET active=? WHERE id=?",(0 if d["active"] else 1,did))
        return {"active":not bool(d["active"])}
def match(c,l,demand_ids=None):
    remaining=l["remaining"]; hours=l["hours_left"]
    if l["cancelled"] or hours<=0 or remaining<=.001:return {"offers":[],"allocated":0,"unmatched":remaining,"gross":0,"fee":0,"net":0,"excluded":[],"hours_left":hours}
    valid=[];excluded=[];candidates=[];fee_per_kg=200/120
    for d in rows(c,DEMAND_SQL+" WHERE d.active=1 AND LOWER(d.crop)=LOWER(?) AND d.remaining>0",(l["crop"],)):
        if demand_ids is not None and d["id"] not in demand_ids:continue
        if d["eta"]>=hours:excluded.append({"buyer":d["buyer"],"reason":"Pickup ETA exceeds deadline","eta":d["eta"]})
        elif d["price"]<=fee_per_kg:excluded.append({"buyer":d["buyer"],"reason":"Price does not cover estimated collection fee","eta":d["eta"]})
        else:candidates.append(d)
    max_net=max([d["price"]-fee_per_kg for d in candidates] or [1])
    for d in candidates:
        urgency=max(0,1-d["eta"]/hours);payout=(d["price"]-fee_per_kg)/max_net;distance=1/(1+d["distance"]/20)
        d["score"]=round(.45*urgency+.30*payout+.25*distance,4)
        d["components"]={"urgency":round(urgency,3),"payout":round(payout,3),"distance":round(distance,3)}
        valid.append(d)
    valid.sort(key=lambda d:(-d["score"],d["eta"],d["id"]))
    allocated=[];left=remaining
    for d in valid:
        qty=round(min(left,d["remaining"]),2)
        if qty<=0:break
        fee=round(qty*fee_per_kg,2)
        allocated.append({**d,"kg":qty,"gross":round(qty*d["price"],2),"fee":fee,"net":round(qty*d["price"]-fee,2)})
        left=round(left-qty,2)
    gross=round(sum(x["gross"] for x in allocated),2);fee=round(sum(x["fee"] for x in allocated),2)
    return {"offers":allocated,"allocated":round(remaining-left,2),"unmatched":left,"gross":gross,"fee":fee,"net":round(gross-fee,2),"excluded":excluded,"hours_left":hours}
@app.get("/api/lots/{lid}/matches")
def preview_matches(lid:int,u=Depends(user)):
    role(u,"farmer","fpo")
    with db() as c:
        l=get_lot(c,lid,u);return {"lot":l,**match(c,l)}
@app.post("/api/lots/{lid}/allocate")
def allocate(lid:int,body:MatchConfirm,u=Depends(user)):
    role(u,"farmer")
    with db(True) as c:
        l=get_lot(c,lid,u);result=match(c,l,body.demand_ids)
        if not result["offers"]:fail(409,"No feasible demand for this lot at the moment.")
        for o in result["offers"]:
            c.execute("UPDATE demands SET remaining=ROUND(remaining-?,2) WHERE id=?",(o["kg"],o["id"]))
            c.execute("INSERT INTO orders(lot_id,demand_id,buyer_id,kg,price,fee,score,created_at) VALUES(?,?,?,?,?,?,?,?)",(lid,o["id"],o["buyer_id"],o["kg"],o["price"],o["fee"],o["score"],stamp()))
            event(c,u["id"],f"Reserved {o['kg']:g} kg for {o['buyer']}; awaiting buyer confirmation.","info",lid,o["buyer_id"])
        return result
@app.post("/api/orders/{oid}/decision")
def order_decision(oid:int,body:Decision,u=Depends(user)):
    with db(True) as c:
        o=get_order(c,oid)
        if body.action in ("accept","reject"):
            role(u,"buyer")
            if o["buyer_id"]!=u["id"]:fail(403,"This offer belongs to another buyer.")
        else:
            role(u,"farmer")
            if o["farmer_id"]!=u["id"]:fail(403,"This offer belongs to another farmer.")
        if o["status"]!="pending":fail(409,"Only pending offers can be changed here.")
        if body.action=="accept" and hours_left(o["deadline"])<=o["eta"]:fail(409,"Pickup cannot meet the deadline. Reject the offer.")
        status={"accept":"accepted","reject":"rejected","cancel":"cancelled"}[body.action]
        c.execute("UPDATE orders SET status=? WHERE id=?",(status,oid))
        if status!="accepted":restore(c,o)
        event(c,u["id"],f"Order HR-O{oid:04} {status}.","success" if status=="accepted" else "warning",o["lot_id"],o["buyer_id"])
        return {"status":status}
@app.post("/api/orders/{oid}/release")
def release_order(oid:int,u=Depends(user)):
    role(u,"fpo")
    with db(True) as c:
        o=get_order(c,oid)
        if o["status"] not in ("accepted","scheduled"):
            fail(409,"Only accepted or scheduled, uncollected orders can be released.")
        c.execute("UPDATE orders SET status='cancelled' WHERE id=?",(oid,))
        restore(c,o)
        event(c,u["id"],f"FPO released order HR-O{oid:04}; demand capacity restored.","warning",o["lot_id"],o["buyer_id"])
        update_run(c,o["run_id"])
        return {"status":"cancelled"}
@app.post("/api/runs")
def create_run(body:RunInput,u=Depends(user)):
    role(u,"fpo")
    with db(True) as c:
        selected=[get_order(c,i) for i in dict.fromkeys(body.order_ids)]
        if any(o["status"]!="accepted" for o in selected):fail(409,"Choose buyer-accepted orders only.")
        if len({o["location"].strip().lower() for o in selected})!=1:fail(422,"Pool orders from the same collection point.")
        if any(hours_left(o["deadline"])<=o["eta"] for o in selected):fail(409,"One or more pickups cannot meet the deadline.")
        rid=c.execute("INSERT INTO runs(location,created_by,created_at) VALUES(?,?,?)",(selected[0]["location"],u["id"],stamp())).lastrowid
        for o in selected:
            c.execute("UPDATE orders SET status='scheduled',run_id=? WHERE id=?",(rid,o["id"]))
            event(c,u["id"],f"Order HR-O{o['id']:04} scheduled on run HR-R{rid:03}.","success",o["lot_id"],o["buyer_id"])
        return {"id":rid}
@app.post("/api/orders/{oid}/inspect")
def inspect_order(oid:int,body:Inspection,u=Depends(user)):
    role(u,"fpo")
    with db(True) as c:
        o=get_order(c,oid)
        if o["status"]!="scheduled":fail(409,"Schedule this order before inspection.")
        if body.passed and hours_left(o["deadline"])<=0:fail(409,"Pickup deadline passed. Reject and record a reason.")
        status="picked_up" if body.passed else "rejected"
        c.execute("UPDATE orders SET status=?,inspection=? WHERE id=?",(status,body.notes.strip(),oid))
        if not body.passed:restore(c,o)
        event(c,u["id"],f"Order HR-O{oid:04}: {'manual inspection passed; collected' if body.passed else 'inspection rejected; capacity returned'}.","success" if body.passed else "warning",o["lot_id"],o["buyer_id"])
        update_run(c,o["run_id"])
        return {"status":status}
@app.post("/api/orders/{oid}/deliver")
def deliver(oid:int,body:Delivery,u=Depends(user)):
    role(u,"fpo")
    with db(True) as c:
        o=get_order(c,oid)
        if o["status"]!="picked_up":fail(409,"Complete manual inspection and pickup first.")
        if body.actual_kg>o["kg"]+.001:fail(422,"Accepted weight cannot exceed allocated weight.")
        actual=round(body.actual_kg,2);receipt=f"HR-RCP-{oid:05}-{secrets.token_hex(3).upper()}"
        c.execute("UPDATE orders SET status='delivered',actual_kg=?,receipt=?,delivered_at=?,inspection=? WHERE id=?",(actual,receipt,stamp(),(o["inspection"] or "")+(" | Delivery: "+body.notes.strip() if body.notes else ""),oid))
        if actual<o["kg"]:restore(c,o,round(o["kg"]-actual,2))
        event(c,u["id"],f"Delivered {actual:g} kg {o['crop'].lower()}; receipt {receipt}.","success",o["lot_id"],o["buyer_id"])
        update_run(c,o["run_id"])
        return {"receipt":receipt,"accepted_kg":actual,"net":round(actual*o["price"]-o["fee"],2)}
@app.get("/api/receipts.csv")
def receipts(u=Depends(user)):
    q=ORDER_SQL+" WHERE o.status='delivered'";args=()
    if u["role"]=="farmer":q+=" AND l.farmer_id=?";args=(u["id"],)
    elif u["role"]=="buyer":q+=" AND o.buyer_id=?";args=(u["id"],)
    with db() as c:data=rows(c,q,args)
    f=io.StringIO();w=csv.writer(f)
    w.writerow(["receipt","crop","farmer","buyer","delivered_kg","price_inr_per_kg","estimated_pickup_fee_inr","net_inr","delivered_at"])
    def safe(v):return "'"+v if isinstance(v,str) and v.startswith(("=","+","-","@","\t","\r")) else v
    for o in data:w.writerow([safe(o[k]) for k in ["receipt","crop","farmer","buyer","actual_kg","price","fee"]]+[round(o["actual_kg"]*o["price"]-o["fee"],2),o["delivered_at"]])
    return StreamingResponse(iter([f.getvalue()]),media_type="text/csv",headers={"Content-Disposition":"attachment; filename=harvestrelay_receipts.csv"})
