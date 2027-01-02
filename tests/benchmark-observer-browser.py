"""Optional browser smoke test: Python Playwright + Chromium. No internet requests."""
from pathlib import Path
import http.server, threading, functools, tempfile, json, os
from playwright.sync_api import sync_playwright
DOCS = Path(__file__).resolve().parents[1] / "docs"
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(Quiet,directory=str(DOCS)))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f"http://127.0.0.1:{server.server_port}"
GENESIS="355df584875be7a1f2d5c581afc3e6cb161e70fc9ea114922336139c16a9f454"
def hx(n): return f"{n:064x}"
try:
    with sync_playwright() as p:
        binary=os.getenv("CHROMIUM_PATH")
        browser=p.chromium.launch(**({"executable_path":binary} if binary else {}))
        context=browser.new_context(viewport={"width":1240,"height":900},accept_downloads=True)
        page=context.new_page()
        errors=[]; calls=[]; unexpected=[]
        def route(r):
            if r.request.url.startswith(origin+"/"): return r.continue_()
            if not r.request.url.startswith("https://api-testnet.iceroot.com/api/"):
                unexpected.append(r.request.url); return r.abort()
            calls.append(r.request.url)
            if r.request.url.endswith("/network/status"):
                data={"current_block_identifier":{"index":156,"hash":hx(156)},"current_block_timestamp":1797012000000+156*8000,"genesis_block_identifier":{"index":1,"hash":GENESIS},"sync_status":{"synced":True,"current_index":156},"metadata":{"chain_id":17668,"finalized_height":106}}
            elif r.request.url.endswith("/block"):
                n=r.request.post_data_json["block_identifier"]["index"]
                data={"block":{"block_identifier":{"index":n,"hash":hx(n)},"parent_block_identifier":{"index":n-1,"hash":hx(n-1)},"timestamp":1797012000000+n*8000,"metadata":{"finalized":True,"number_of_transactions":2,"payload_length":800,"size":4300},"transactions":[{"metadata":{"kind":"block"}},{"metadata":{"kind":"transaction"}},{"metadata":{"kind":"transaction"}}]}}
            else:
                unexpected.append(r.request.url); return r.abort()
            r.fulfill(status=200,json=data,headers={"Access-Control-Allow-Origin":"*"})
        page.route("**/*",route)
        page.on("pageerror",lambda exc:errors.append(str(exc)))
        page.goto(origin+"/benchmark-observer.html")
        page.locator("#demo").click()
        assert page.locator(".metric-card").count()==3
        assert page.locator("#source").inner_text()=="SYNTHETIC DEMO"
        assert not calls
        page.locator("#tr").click()
        assert page.locator("#source").inner_text()=="SENTETİK DEMO"
        assert "Aşama karşılaştırması" in page.locator("#results").inner_text()
        page.set_viewport_size({"width":390,"height":844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.locator("#en").click()
        page.set_viewport_size({"width":1240,"height":900})
        with tempfile.TemporaryDirectory() as tmp:
            with page.expect_download() as download:
                page.locator("#save").click()
            file=Path(tmp)/"observation.json";download.value.save_as(file)
            assert json.loads(file.read_text())["captures"][0]["source"]=="demo"
            page.locator("#reset").click();assert page.locator("#results").is_hidden()
            page.locator("#load").set_input_files(str(file))
            page.wait_for_function("document.querySelectorAll('.metric-card').length===3")
            assert "Evidence opened" in page.locator("#status").inner_text()
            assert not calls
        page.locator("#reset").click()
        page.locator("#live").click()
        page.wait_for_function("document.querySelectorAll('.metric-card').length===1",timeout=25000)
        assert len(calls)==9,calls
        assert page.locator("#source").inner_text()=="PUBLIC API DATA"
        assert page.locator(".big").inner_text()=="0.25"
        assert not unexpected and not errors,(unexpected,errors)
        if os.environ.get("OBSERVER_SCREENSHOT"):
            page.locator("#reset").click();page.locator("#demo").click()
            page.screenshot(path=os.environ["OBSERVER_SCREENSHOT"],full_page=True)
        browser.close()
    print("PASS: browser demo offline, EN/TR, 390px layout, JSON roundtrip, mocked public capture (9 calls), no unexpected network calls or JS exceptions")
finally:
    server.shutdown()
