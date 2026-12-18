import asyncio
from playwright.async_api import async_playwright
B="http://localhost:8830"; O="/home/claude/store/raw"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width":390,"height":760}, device_scale_factor=2)
        await ctx.add_init_script("window.__PREVIEW_UNLOCK=true")
        pg = await ctx.new_page()
        await pg.goto(B+"/index.html"); await pg.wait_for_timeout(2000)
        await pg.screenshot(path=f"{O}/intro.png")
        await pg.click("#startBtn"); await pg.wait_for_timeout(600)
        for i in range(5):
            btns = await pg.query_selector_all("#scale button")
            await btns[[1,5,2,6,0][i]].click(); await pg.wait_for_timeout(350)
        await pg.screenshot(path=f"{O}/quiz.png")
        for i in range(43):
            btns = await pg.query_selector_all("#scale button")
            if not btns: break
            await btns[[0,6,1,5,2,4][i%6]].click(); await pg.wait_for_timeout(250)
        await pg.wait_for_timeout(3500)
        await pg.screenshot(path=f"{O}/result.png")
        await pg.screenshot(path=f"{O}/result_full.png", full_page=True)
        await pg.goto(B+"/square.html"); await pg.wait_for_timeout(3500)
        await pg.screenshot(path=f"{O}/square.png")
        await pg.screenshot(path=f"{O}/square_full.png", full_page=True)
        await b.close()
asyncio.run(main())
