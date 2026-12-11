import http.client
import json
import os
from pathlib import Path
import tempfile
import threading
import time
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

os.environ['GIDEON_TEST_MODE']='1'
from server import App, make_server


class AppTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def test_restart_recovers_tasks_and_notes(self):
        app=App(self.tmp.name)
        job=app.enqueue('task','later',None)
        with app.db() as d:
            d.execute("UPDATE entries SET state='running' WHERE id=?",(job,))
            d.execute("INSERT INTO notes VALUES (1,'short answers')")
        restored=App(self.tmp.name)
        self.assertEqual(restored.state()['entries'][0]['state'],'queued')
        self.assertEqual(restored.state()['notes'],'short answers')
        restored.save_profile({'id':'demo','model':'demo'})
        self.assertTrue(restored.run_next())
        self.assertEqual(restored.state()['entries'][0]['answer'],'Demo completed: later')

    def test_fallback_respects_priority_and_quota(self):
        app=App(self.tmp.name)
        app.save_profile({'id':'gemini','key':'test-one','model':'example','priority':1})
        app.save_profile({'id':'nvidia','key':'test-two','model':'example','priority':2})
        app.enqueue('chat','hello',None)
        limit=HTTPError('https://example.invalid',429,'Too many requests',None,None)
        with patch.object(app,'call',side_effect=[limit,'hello back']) as mocked:
            app.run_next()
        self.assertEqual([c.args[0] for c in mocked.call_args_list],['gemini','nvidia'])
        self.assertEqual(app.state()['entries'][0]['provider'],'nvidia')
        self.assertNotIn('test-one',json.dumps(app.state()))
        self.assertNotIn(b'test-one', (Path(self.tmp.name)/'gideon.db').read_bytes())

    def test_provider_rejects_paid_openrouter_ids_and_reminder_runs_when_due(self):
        app=App(self.tmp.name)
        with self.assertRaises(ValueError):
            app.save_profile({'id':'openrouter','key':'sample','model':'paid-model'})
        job=app.enqueue('reminder','stretch',int(time.time())+1000)
        self.assertFalse(app.run_next())
        with app.db() as d:
            d.execute('UPDATE entries SET due=0 WHERE id=?',(job,))
        self.assertTrue(app.run_next())
        self.assertEqual(app.state()['entries'][0]['answer'],'Reminder: stretch')


class HttpTest(unittest.TestCase):
    def setUp(self):
        path=tempfile.TemporaryDirectory()
        self.addCleanup(path.cleanup)
        self.s=make_server(path.name,0,('gideon.example.test',))
        self.port=self.s.server_port
        self.host=f'127.0.0.1:{self.port}'
        self.thread=threading.Thread(target=self.s.serve_forever,daemon=True)
        self.thread.start()
        self.addCleanup(self.s.server_close)
        self.addCleanup(self.s.shutdown)

    def req(self,method,url,body=None,cookie=None,host=None,origin=None):
        c=http.client.HTTPConnection('127.0.0.1',self.port,timeout=5)
        headers={'Host':host or self.host}
        if body is not None:
            headers.update({'Content-Type':'application/json','Origin':origin or 'http://'+self.host})
            body=json.dumps(body)
        if cookie:headers['Cookie']=cookie
        try:
            c.request(method,url,body,headers)
            r=c.getresponse()
            return r.status, r.getheader('Set-Cookie'),r.read()
        finally:c.close()

    def test_android_entry_and_persistent_task_api(self):
        for url in ('/','/app.js','/sw.js','/manifest.webmanifest','/icon-192.png','/icon-512.png'):
            self.assertEqual(self.req('GET',url)[0],200)
        self.assertEqual(self.req('GET','/api/state')[0],401)
        self.assertEqual(self.req('GET','/api/state',host='invalid.example')[0],403)
        self.assertEqual(self.req('POST','/api/login',{'code':'bad'})[0],403)
        self.assertEqual(self.req('POST','/api/login',{'code':'bad'},origin='https://unrelated.invalid')[0],403)
        status,cookie,_=self.req('POST','/api/login',{'code':self.s.app.token},
            host='gideon.example.test',origin='https://gideon.example.test')
        self.assertEqual(status,200)
        self.assertIn('HttpOnly',cookie)
        self.assertIn('Secure',cookie)
        self.assertNotIn(self.s.app.token,cookie)
        cookie=cookie.split(';')[0]
        self.assertEqual(self.req('POST','/api/providers',{'id':'demo','model':'demo'},cookie)[0],200)
        self.assertEqual(self.req('POST','/api/entries',{'kind':'task','prompt':'make a plan'},cookie)[0],201)
        self.assertTrue(self.s.app.run_next()) # no client required
        status,_,body=self.req('GET','/api/state',cookie=cookie)
        self.assertEqual(status,200)
        self.assertEqual(json.loads(body)['entries'][0]['answer'],'Demo completed: make a plan')
        self.assertNotIn(self.s.app.token.encode(),body)


if __name__=='__main__':
    unittest.main()
