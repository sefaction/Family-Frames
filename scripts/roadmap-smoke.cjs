const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),{once}=require('node:events');
(async()=>{
  const {createApp}=await import('../src/server.mjs');
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'stories-smoke-'));
  const server=createApp({dataDir:dir,adminPassword:''});
  let browser;
  try{
    server.listen(0,'127.0.0.1');await once(server,'listening');
    const url='http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true});
    const admin=await browser.newPage({viewport:{width:360,height:760}});
    const player=await browser.newPage({viewport:{width:800,height:480}});
    const errors=[];
    for(const page of [admin,player]){
      page.setDefaultTimeout(10000);
      page.on('pageerror',err=>errors.push(err.message));
    }
    const button=name=>admin.getByRole('button',{name,exact:true});
    const click=name=>button(name).click();
    const profiles=()=>admin.evaluate(()=>fetch('/api/manage/frames').then(r=>r.json()));
    await admin.goto(url);
    const [frame]=await profiles();
    await click('Edit Demo alpha');await click('Photo stories');
    await click('Preview story');await admin.locator('.story-grid img').nth(1).waitFor();
    await click('Play once');await admin.getByText(/Playing once/).waitFor();
    const shown=()=>player.waitForResponse(r=>r.url().includes('/api/shown/')&&r.status()===200);
    await Promise.all([shown(),player.goto(url+frame.displayPath)]);
    const current=()=>player.locator('.photo-layer.visible img').first().getAttribute('src');
    assert.ok((await current()).endsWith('/dawn'));
    await player.waitForTimeout(350);
    await Promise.all([shown(),player.locator('#next').click()]);
    assert.ok((await current()).endsWith('/forest'));
    const feed=()=>admin.request.get(url+'/api'+frame.displayPath+'?smart=1').then(r=>r.json());
    assert.equal((await feed()).images.length,2);
    await click('Close');
    await admin.getByLabel('Minimum visible people per photo').selectOption('3');
    await click('Apply to frame');await admin.getByText('Changes saved.').waitFor();
    assert.equal((await feed()).images.length,0);
    assert.equal((await admin.request.get(url+await current())).status(),404);
    await click('Edit Demo alpha');
    await admin.getByLabel('Minimum visible people per photo').selectOption('0');
    await click('Apply to frame');await admin.getByText('Changes saved.').waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS mobile story preview, sequential playback, completion and strict group filtering');
  }finally{
    await browser?.close();
    await new Promise(resolve=>server.close(resolve));
    fs.rmSync(dir,{recursive:true,force:true});
  }
})().catch(err=>{console.error(err);process.exitCode=1});
