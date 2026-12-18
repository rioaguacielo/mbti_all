import asyncio
from playwright.async_api import async_playwright
B="http://localhost:8830"; O="/home/claude/store/raw"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width":390,"height":760}, device_scale_factor=2)
        await ctx.add_init_script("window.__PREVIEW_UNLOCK=true")
        await ctx.add_init_script("localStorage.setItem('mbti_all_last','ENFP');localStorage.setItem('mbti_all_last_p',JSON.stringify({EI:72,SN:31,TF:36,JP:33}))")
        pg = await ctx.new_page()
        await pg.goto(B+"/index.html?r=ENFP&p=72-31-36-33"); await pg.wait_for_timeout(2500)
        await pg.screenshot(path=f"{O}/result.png")
        for el,name in [("#rAxes","axes"),("#rSays","says"),("#sqPreview","sqprev"),("#rJobs","jobs"),("#tqText","talk")]:
            await pg.evaluate(f"document.querySelector('{el}').scrollIntoView({{block:'start'}}); window.scrollBy(0, '{el}'=='#tqText' ? -150 : -70)")
            await pg.wait_for_timeout(500)
            await pg.screenshot(path=f"{O}/{name}.png")
        await pg.evaluate("document.getElementById('allTypesBtn').click()"); await pg.wait_for_timeout(1200)
        await pg.evaluate("window.scrollTo(0,0)"); await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"{O}/types.png")
        await b.close()
asyncio.run(main())
