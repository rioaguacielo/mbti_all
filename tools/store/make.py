import asyncio
from playwright.async_api import async_playwright
FS="file:///home/claude/mbti_all/node_modules/@fontsource"
RAW="file:///home/claude/store/raw"
BASE=f"""<link rel=stylesheet href="{FS}/gaegu/korean-700.css"><link rel=stylesheet href="{FS}/gaegu/latin-700.css">
<link rel=stylesheet href="{FS}/nanum-pen-script/korean-400.css"><link rel=stylesheet href="{FS}/nanum-pen-script/latin-400.css">
<style>
*{{margin:0;box-sizing:border-box}}
body{{width:{{W}}px;height:{{H}}px;overflow:hidden;background:#FBF7EE;font-family:Gaegu,sans-serif;color:#2B2926;position:relative;
background-image:repeating-linear-gradient(transparent 0 37px,rgba(120,150,190,.18) 37px 38px)}}
.pen{{font-family:'Nanum Pen Script';color:#D9534F;font-size:34px}}
h1{{font-weight:700;letter-spacing:-.06em;line-height:1.18}}
.mk{{background:linear-gradient(transparent 58%,#FFE58A 58% 92%,transparent 92%);padding:0 4px}}
.sheet{{position:absolute;background:#FFFEFA;border:3.5px solid #2B2926;border-radius:14px 22px 12px 24px/22px 12px 24px 14px;
box-shadow:6px 7px 0 rgba(43,41,38,.14);overflow:hidden}}
.sheet img{{display:block;width:100%}}
.tape{{position:absolute;height:34px;width:150px;opacity:.85;z-index:3}}
</style>"""
def portrait(img, label, l1, l2, tilt, tape, top=0):
    return (BASE.replace("{W}","636").replace("{H}","1048")+f"""
<div style="position:absolute;left:52px;top:58px;right:40px">
 <div class=pen>{label}</div>
 <h1 style="font-size:60px;margin-top:6px">{l1}<br><span class=mk>{l2}</span></h1>
</div>
<div class=tape style="left:243px;top:282px;background:{tape};transform:rotate({-tilt*1.6}deg)"></div>
<div class=sheet style="left:68px;top:300px;width:500px;height:820px;transform:rotate({tilt}deg)">
 <img src="{RAW}/{img}.png" style="margin-top:-{top}px"></div>""")
SHOTS=[
 ("1","intro","오늘의 나, 알아보기","48문항, 7분이면","내 성격 유형 끝!",-1.2,"#BFE8D6",0),
 ("2","quiz","고민은 짧게","솔직하게 7칸 중","하나만 콕!",1.0,"#FFD2D6",0),
 ("3","result","16가지 캐릭터","나랑 닮은 캐릭터로","내 유형 만나기",-0.9,"#FFE58A",0),
 ("4","axes","퍼센트 분석","4가지 성향을","그래프로 한눈에",1.1,"#BFE8D6",0),
 ("5","talk","유형별 광장","같은 유형 친구들과","광장에서 수다 떨기",-1.0,"#FFD2D6",0),
]
LAND=(BASE.replace("{W}","1504").replace("{H}","741")+f"""
<div style="position:absolute;left:90px;top:190px;width:560px">
 <div class=pen style="font-size:40px">48문항 성격 유형 검사</div>
 <h1 style="font-size:96px;margin-top:8px">모두의 <span class=mk>MBTI</span></h1>
 <p style="font-size:38px;margin-top:22px;font-weight:700;color:#57524B;line-height:1.35">퍼센트 분석부터 16가지 유형 구경,<br>같은 유형끼리 수다 떠는 광장까지</p>
</div>
<div class=tape style="left:800px;top:77px;background:#BFE8D6;transform:rotate(4deg)"></div>
<div class=sheet style="left:760px;top:95px;width:300px;height:587px;transform:rotate(-2.5deg)"><img src="{RAW}/intro.png"></div>
<div class=tape style="left:1160px;top:57px;background:#FFD2D6;transform:rotate(-3deg)"></div>
<div class=sheet style="left:1110px;top:75px;width:300px;height:587px;transform:rotate(2deg)"><img src="{RAW}/result.png"></div>""")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox","--allow-file-access-from-files"])
        for n,img,lab,l1,l2,t,tp,top in SHOTS:
            pg = await b.new_page(viewport={"width":636,"height":1048})
            open(f"/home/claude/store/p{n}.html","w").write(portrait(img,lab,l1,l2,t,tp,top))
            await pg.goto(f"file:///home/claude/store/p{n}.html"); await pg.wait_for_timeout(800)
            await pg.screenshot(path=f"/home/claude/store/out/screenshot_portrait_{n}.png"); await pg.close()
        pg = await b.new_page(viewport={"width":1504,"height":741})
        open("/home/claude/store/land.html","w").write(LAND)
        await pg.goto("file:///home/claude/store/land.html"); await pg.wait_for_timeout(800)
        await pg.screenshot(path="/home/claude/store/out/screenshot_landscape_1.png")
        await b.close()
asyncio.run(main())
