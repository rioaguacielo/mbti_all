import asyncio
from playwright.async_api import async_playwright
FS="file:///home/claude/mbti_all/node_modules/@fontsource"
def char(color, stroke):
    return f'''<svg viewBox="0 -8 150 158" width="300" height="316">
<path d="M75 18 C75 8 80 2 86 -2" stroke="{stroke}" stroke-width="5" fill="none" stroke-linecap="round"/>
<path d="M86 -2 l3 6 6 1 -4.5 4 1 6 -5.5 -3 -5.5 3 1 -6 -4.5 -4 6 -1z" fill="#FDE047" stroke="#2B2926" stroke-width="1.5"/>
<path d="M75 16 C114 16 136 44 136 80 C136 118 110 142 75 142 C38 142 14 118 14 80 C14 44 36 16 75 16Z" fill="#FFE3E6" stroke="#2B2926" stroke-width="4"/>
<circle cx="57" cy="76" r="9" fill="#1C1A27"/><circle cx="93" cy="76" r="9" fill="#1C1A27"/>
<circle cx="60" cy="72" r="3" fill="#fff"/><circle cx="96" cy="72" r="3" fill="#fff"/>
<ellipse cx="42" cy="94" rx="10" ry="6" fill="{color}" opacity=".4"/><ellipse cx="108" cy="94" rx="10" ry="6" fill="{color}" opacity=".4"/>
<path d="M62 98 q13 14 26 0" fill="#1C1A27"/><path d="M68 103 q7 5 14 0" fill="#FB7185"/></svg>'''
def page(bg, rule, word, mk, stroke):
    return f'''<link rel=stylesheet href="{FS}/gaegu/latin-700.css"><style>*{{margin:0}}
body{{width:600px;height:600px;overflow:hidden;background:{bg};position:relative;
background-image:repeating-linear-gradient(transparent 0 47px,{rule} 47px 49px)}}
.c{{position:absolute;left:150px;top:40px;transform:rotate(-4deg)}}
.w{{position:absolute;left:0;right:0;top:372px;text-align:center;font:700 150px/1 Gaegu;letter-spacing:-4px;color:{word}}}
.w span{{background:linear-gradient(transparent 55%,{mk} 55% 90%,transparent 90%);padding:0 14px}}
.t{{position:absolute;left:40px;top:36px;width:150px;height:44px;background:#BFE8D6;opacity:.9;transform:rotate(-28deg)}}
.t2{{position:absolute;right:34px;top:300px;width:120px;height:40px;background:#FFD2D6;opacity:.9;transform:rotate(-14deg)}}
</style><div class=t></div><div class=t2></div><div class=c>{char("#E11D48",stroke)}</div><div class=w><span>MBTI</span></div>'''
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox","--allow-file-access-from-files"])
        for name,args in [("app_logo",("#FBF7EE","rgba(120,150,190,.20)","#2B2926","#FFE58A","#2B2926")),
                          ("app_logo_dark",("#26241F","rgba(255,255,255,.06)","#FBF7EE","rgba(217,83,79,.75)","#FBF7EE"))]:
            open(f"{name}.html","w").write(page(*args))
            pg = await b.new_page(viewport={"width":600,"height":600})
            await pg.goto(f"file:///home/claude/store/{name}.html"); await pg.wait_for_timeout(700)
            await pg.screenshot(path=f"out/{name}.png"); await pg.close()
        await b.close()
asyncio.run(main())
