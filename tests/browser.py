"""Run with Python Playwright and a local Chromium against npm run dev or the standalone file."""

import sys, shutil
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000/"
with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=shutil.which("chromium"),
        args=["--no-sandbox", "--disable-dev-shm-usage"],
    )
    page = b.new_page(
        viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True
    )
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(3500)
    # replace only the game's frame clock, run each simulated frame at 10fps (60 physics steps per second)
    page.add_init_script("""let seed=103; Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
 const realRAF=window.requestAnimationFrame.bind(window)
 window.requestAnimationFrame=cb=>{
  if((cb+"").includes("requestAnimationFrame(")&&!(cb+"").includes("playwright")) {window.gameStep=cb;return 1}
  return realRAF(cb)
 }
 // Read the drawn player and bus stop positions in arena coordinates.
 const arc=CanvasRenderingContext2D.prototype.arc
 CanvasRenderingContext2D.prototype.arc=function(x,y,r,...rest){
   if(this.canvas.id==="world"){
     if(r===72)window.ring={x,y}
     if(r===21)window.actor={x,y:y-10}
   }
   return arc.call(this,x,y,r,...rest)
 }
 window.now=0
 window.advance=n=>{if(!window.now)window.now=performance.now()+100;for(let i=0;i<n;i++){window.now+=100;window.gameStep(window.now)}}""")
    page.goto(url, wait_until="networkidle")

    def click(a):
        page.locator('[data-a="' + a + '"]').last.tap()

    def advance(n):
        page.evaluate("advance(" + str(n) + ")")

    def battle(n):
        # Use the same visible cards as a touch player, auto-picking the first where no specific choice is needed.
        page.evaluate(
            """n=>{
          for(let i=0;i<n;i++){
            advance(1)
            document.querySelector('[data-a="pick0"]')?.click()
          }
        }""",
            n,
        )

    def snap(n):
        page.wait_for_timeout(300)
        page.screenshot(path="/tmp/" + n + ".png")

    def scene(s):
        page.locator('#stage[data-scene="' + s + '"]').wait_for()

    def text(s):
        return page.locator(s).inner_text()

    click("book")
    click("book1")
    snap("book")
    click("close")
    click("settings")
    click("toggle:shake")
    click("close")
    click("new")
    for width, height in [(320, 568), (375, 667), (844, 390), (390, 844)]:
        page.set_viewport_size({"width": width, "height": height})
        assert page.locator(".case-route li").count() == 2
        assert not page.locator('[data-a^="file"], .case-route button').count()
        assert page.locator('[data-a="select"]').evaluate(
            "e=>e.getBoundingClientRect().bottom<=innerHeight"
        ), width
        snap("route" + str(width))
    click("select")
    for i, name in enumerate(["血痕", "引灯", "钟阵", "点名"]):
        click("role" + str(i))
        assert name in text("#roleinfo")
        snap("role" + str(i))
    click("role1")
    click("start")
    scene("play")
    advance(16)
    c = page.context.new_cdp_session(page)

    def touch(kind, pts):
        c.send(
            "Input.dispatchTouchEvent",
            {
                "type": "touch" + kind,
                "touchPoints": [
                    {"x": x, "y": y, "id": i + 1} for i, (x, y) in enumerate(pts)
                ],
            },
        )

    touch("Start", [(84, 680)])
    touch("Move", [(120, 680)])
    advance(7)
    start_x = page.evaluate("actor.x")
    touch("Start", [(120, 680), (332, 755)])
    advance(1)
    mid_x = page.evaluate("actor.x")
    snap("dash-trail")
    advance(1)
    end_x = page.evaluate("actor.x")
    assert start_x < mid_x < start_x + 112 <= end_x, (start_x, mid_x, end_x)
    assert text("#dash em")
    snap("multi")
    touch("End", [])
    click("pause")
    timer = text("#timer")
    advance(12)
    assert text("#timer") == timer
    click("build")
    snap("inventory")
    click("close")
    click("close")
    page.keyboard.down("w")
    advance(40)
    snap("edge")
    page.keyboard.up("w")
    page.locator("#skill").tap()
    advance(2)
    snap("skill")
    advance(180)
    assert page.locator(".talent").count() == 3
    timer = text("#timer")
    cash = text("#cash")
    hand = text(".draw")
    advance(20)
    page.keyboard.press("Escape")
    assert text("#timer") == timer and text(".draw") == hand
    snap("level3")
    if page.locator(".talent.强化").count():
        assert "当前效果" in text(".ascend header")
        assert "→" in text(".talent.强化 >> nth=0")
    for width, height in [(320, 568), (568, 320), (844, 390), (390, 844)]:
        page.set_viewport_size({"width": width, "height": height})
        snap("cards" + str(width))
        assert page.locator(".talent").evaluate_all(
            "cards => cards.every(c => c.getBoundingClientRect().left>=0 && c.getBoundingClientRect().right<=innerWidth && c.scrollWidth<=c.clientWidth+1)"
        )
    click("redraw")
    newhand = text(".draw")
    assert hand != newhand
    click("build")
    click("close")
    assert text(".draw") == newhand
    page.reload(wait_until="networkidle")
    click("resume")
    scene("play")
    assert text(".draw") == newhand and text("#timer") == timer
    assert not page.locator('[data-a="redraw"]').count()
    click("pick0")
    assert text("#cash") == cash and text("#lv") == "Lv.2"
    page.reload(wait_until="networkidle")
    click("resume")
    scene("play")
    assert text("#lv") == "Lv.2" and text("#timer") == timer
    battle(540)
    print("After wave 1", text("#app")[:200], errors)
    scene("shop")
    for width, height in [(390, 844), (320, 568), (844, 390), (430, 932)]:
        page.set_viewport_size({"width": width, "height": height})
        snap("shop" + str(width))
        print(width, page.evaluate("document.querySelector('main').scrollHeight"))
    # Separate store fixture for healing, ward limit, refreshed prices and save boundaries.
    original = page.evaluate("JSON.parse(localStorage['zy1:run'])")
    assert original["level"] >= 2 and original["skills"]
    assert sum(o["id"] < 12 for o in original["offers"]) <= 1
    original["offers"][0] = dict(id=3, sold=False, locked=False)
    click("leave")
    page.evaluate(
        's=>localStorage.setItem("zy1:run",JSON.stringify(s))',
        dict(original, version=4, gold=400, hp=15),
    )
    click("resume")
    click("heal")
    click("ward")
    click("ward")
    click("ward")
    after = page.evaluate("JSON.parse(localStorage['zy1:run'])")
    assert after["hp"] == 55 and after["gold"] == 312 and after["wards"] == 2
    click("lock1")
    click("info0")
    snap("info")
    click("buy0")
    click("slot2")
    snap("equip")
    click("equip:2:3")
    assert "30%" in text(".resonance")
    click("refresh")
    saved = page.evaluate("JSON.parse(localStorage['zy1:run'])")
    assert saved["version"] == 5
    assert saved["offers"][1]["locked"] and saved["gear"][2] == 3 and saved["store"]
    page.reload(wait_until="networkidle")
    snap("resume")
    click("resume")
    scene("shop")
    click("next")
    scene("play")
    advance(15)
    page.reload(wait_until="networkidle")
    click("resume")
    scene("play")
    advance(3)
    assert "第二波" in text(".time")
    page.reload(wait_until="networkidle")

    def load(**d):
        page.evaluate(
            's=>localStorage.setItem("zy1:run",JSON.stringify(s))', dict(saved, **d)
        )
        click("resume")
        scene("play")

    load(wave=2, store=False, hp=94, items=[0, 5, 4, 8, 2, 0, 0, 0, 2])
    battle(700)
    scene("shop")
    snap("paper")
    assert "人皮纸" in text(".panel")
    page.reload(wait_until="networkidle")
    click("resume")
    click("sign0")
    data = page.evaluate("JSON.parse(localStorage['zy1:run'])")
    assert data["decisions"] == [0]
    click("next")
    scene("play")
    advance(8)
    page.reload(wait_until="networkidle")
    load(
        wave=5,
        store=False,
        decisions=[0],
        gear=[2, 3, 4, 5],
        owned=[2, 3, 4, 5],
        rev=85,
        hp=94,
        items=[0, 3, 2, 3, 1, 0, 0, 0, 1],
    )
    assert "↓" in text("#revVal") and "压制" in text("#calm")
    battle(46)
    snap("boss")
    page.locator("#skill").tap()
    battle(6)
    snap("magic")
    for i in range(370):
        battle(1)
        if "黄金关押" in text("#hint"):
            break
        if page.locator(".result").count():
            break
    advance(8)
    snap("seal")
    battle(50)
    scene("shop")
    snap("handover")
    assert "借声鬼已关押" in text(".panel")
    chapter_end = page.evaluate("localStorage['zy1:run']")
    page.reload(wait_until="networkidle")
    click("resume")
    click("transfer")
    scene("shop")
    click("next")
    scene("play")
    battle(65)
    snap("terminal")
    assert "第六波" in text(".time")
    assert page.evaluate("JSON.parse(localStorage['zy1:run']).gear") == [2, 3, 4, 5]
    page.evaluate('s=>localStorage.setItem("zy1:run",s)', chapter_end)
    page.reload(wait_until="networkidle")
    click("resume")
    click("short")
    scene("result")
    assert "旧街结案" in text(".result")
    click("title")
    click("new")
    click("select")
    click("role3")
    click("start")
    scene("play")
    assert "第一波" in text(".time") and "复苏" in text("#revVal")
    assert "压制" in text("#calm")
    advance(6)
    page.locator("#skill").tap()
    advance(2)
    snap("pursuit")
    assert "点名" in text("#skill") and int(text("#skill em")) == 12
    page.reload(wait_until="networkidle")
    page.evaluate(
        's=>localStorage.setItem("zy1:run",JSON.stringify(s))',
        dict(saved, wave=7, store=True, decisions=[-1], owned=[2, 3, 10, 11]),
    )
    click("resume")
    assert "没有签字" in text(".transcript")
    click("decline")
    scene("shop")
    click("slot2")
    click("equip:2:11")
    click("slot1")
    click("equip:1:10")
    data = page.evaluate("JSON.parse(localStorage['zy1:run'])")
    assert data["gear"][1:3] == [10, 11] and data["decisions"] == [-1, -1]
    page.reload(wait_until="networkidle")
    load(
        wave=10,
        store=False,
        gear=[2, 3, 4, 5],
        owned=[2, 3, 4, 5],
        rev=85,
        hp=94,
        items=[0, 12, 8, 18, 1, 0, 0, 0, 1],
        decisions=[0, -1],
    )
    # Drive using keyboard events, chasing the same marker shown to the player.
    for i in range(110):
        page.evaluate("""()=>{
    for(let n=0;n<5;n++){
      advance(1)
      document.querySelector('[data-a="pick0"]')?.click()
      const follow=document.querySelector('#hint.gate') && window.ring && window.actor
      const x=follow?ring.x-actor.x:0, y=follow?ring.y-actor.y:0
      for (const [code,on] of Object.entries({KeyW:y<-27,KeyS:y>27,KeyA:x<-27,KeyD:x>27})){
         document.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code}))
      }
    }
  }""")
        if i == 13:
            snap("gate")
        if i == 26:
            snap("lane")
        if page.locator(".result").count():
            break
    snap("result")
    print("After last wave", text("#app")[:200], errors)
    scene("result")
    assert "关押成功" in text(".result") and "第八个人" in text(".result")
    click("title")
    click("book")
    assert "结案报告　2 / 3" in text(".panel")
    click("close")
    click("new")
    click("select")
    click("role0")
    click("start")
    scene("play")
    page.reload(wait_until="networkidle")
    load(
        version=4,
        arrival=6,
        wave=10,
        store=False,
        hp=1,
        wards=0,
        skills={},
        gear=[2, -1, -1, -1],
        items=[0] * 17,
    )
    assert "第十波" in text(".time")
    battle(1100)
    scene("result")
    assert "行动中断" in text(".result")
    click("retry")
    scene("play")
    assert "第一波" in text(".time")
    fresh = page.evaluate("JSON.parse(localStorage['zy1:run'])")
    assert fresh["arrival"] == fresh["wave"] == 1 and len(fresh["owned"]) == 1
    advance(15)
    page.keyboard.press("q")
    page.keyboard.press("e")
    advance(3)
    assert text("#skill em") == "停攻"
    snap("calm")
    advance(20)
    assert not text("#skill em")
    page.keyboard.press("e")
    advance(2)
    assert int(text("#skill em")) >= 10
    for role, name in [(0, "血痕"), (2, "钟阵")]:
        page.reload(wait_until="networkidle")
        load(hero=role, wave=1, store=False, gear=[-1] * 4, owned=[], skills={}, rev=0)
        advance(6)
        page.locator("#skill").tap()
        advance(2)
        assert name in text("#skill") and int(text("#skill em")) >= 10
        snap("cast" + str(role))
    print("Browser checks complete", errors)
    assert not errors
