"""Optional Android-width UI smoke test (Playwright and Chromium required)."""
import os
from pathlib import Path
import sys
import tempfile
import threading

from playwright.sync_api import sync_playwright

os.environ['GIDEON_TEST_MODE']='1'
sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
from server import make_server

with tempfile.TemporaryDirectory() as data:
    s=make_server(data,0)
    threading.Thread(target=s.serve_forever,daemon=True).start()
    worker=threading.Thread(target=s.app.worker,daemon=True)
    worker.start()
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'))
            context=browser.new_context(**p.devices['Pixel 7'])
            page=context.new_page()
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            url=f'http://127.0.0.1:{s.server_port}'
            page.goto(url)
            page.get_by_label('Pairing code').fill(s.app.token)
            page.get_by_role('button',name='Pair device').click()
            page.get_by_role('button',name='Settings').click()
            page.get_by_label('Provider',exact=True).select_option('demo')
            page.get_by_role('button',name='Save provider').click()
            page.get_by_text('Provider saved.',exact=True).wait_for()
            page.get_by_role('button',name='Chat',exact=True).click()
            page.get_by_label('Message Gideon').fill('Hello from my phone')
            page.get_by_role('button',name='Send',exact=True).click()
            page.get_by_text('Demo completed: Hello from my phone',exact=False).wait_for()
            page.get_by_role('button',name='Activity').click()
            page.get_by_label('What should Gideon remember or work on?').fill('persist this task')
            page.get_by_role('button',name='Queue it').click()
            page.get_by_text('Queued on your laptop.',exact=True).wait_for()
            page.close()
            page=context.new_page()
            page.goto(url)
            page.get_by_role('button',name='Activity').click()
            page.get_by_text('Demo completed: persist this task',exact=True).wait_for()
            assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'mobile overflow'
            assert not errors, errors
            browser.close()
        print('Mobile UI passed: pair, provider settings, chat, close and reopen queued task.')
    finally:
        s.shutdown()
        s.server_close()
        s.app.stop.set()
        worker.join(timeout=3)
