const {chromium}=require('playwright');
const {mkdtemp,rm}=require('node:fs/promises');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {once}=require('node:events');
const assert=require('node:assert/strict');

(async()=>{
  const {createApp}=await import('../src/server.mjs');
  const dir=await mkdtemp(join(tmpdir(),'playback-smoke-'));
  const app=createApp({dataDir:dir,adminPassword:''});
  let browser;
  try{
    app.listen(0,'127.0.0.1');await once(app,'listening');
    const url='http://127.0.0.1:'+app.address().port;
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true});
    const home=await browser.newPage({viewport:{width:360,height:760}});
    const player=await browser.newPage({viewport:{width:800,height:480}});
    const errors=[];
    for(const page of [home,player]){
      page.setDefaultTimeout(8000);
      page.on('pageerror',err=>errors.push(err.message));
    }
    await home.goto(url);
    const card=home.locator('article').filter({hasText:'Demo alpha'});
    const history=()=>card.getByRole('button',{name:'History'}).click();
    const close=()=>home.getByRole('button',{name:'Close',exact:true}).click();
    await card.locator('img').waitFor();
    await history();
    await home.getByText(/No photos reported/).waitFor();await close();
    const [frame]=await (await home.request.get(url+'/api/manage/frames')).json();
    const load=()=>player.goto(url+frame.displayPath);
    const shown=()=>player.waitForResponse(r=>r.url().includes('/api/shown/')&&r.status()===200);
    await player.route('**/media/**',route=>route.abort());
    await load();await player.getByText(/Image unavailable/).waitFor();
    await history();await home.getByText(/No photos reported/).waitFor();await close();
    await player.unroute('**/media/**');
    await Promise.all([shown(),load()]);
    const current=()=>player.locator('.photo-layer.visible img').getAttribute('src');
    const first=await current();
    await player.waitForTimeout(350);
    await Promise.all([shown(),player.reload()]);
    assert.notEqual(await current(),first);
    await player.locator('#pause').click();
    await player.waitForTimeout(350);
    await Promise.all([shown(),player.locator('#previous').click()]);
    assert.equal(await current(),first);
    await history();
    const photos=home.locator('.recent-photo img');
    await photos.nth(1).waitFor();
    await home.waitForFunction(()=>Array.from(document.querySelectorAll('.recent-photo img')).every(i=>i.naturalWidth>0));
    assert.equal(await photos.count(),2);
    await photos.first().click();
    assert.equal(await home.locator('.recent-photo[aria-expanded=true]').count(),1);
    assert.ok(await home.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await photos.first().click();
    await close();
    // Exercise two failed images before the first healthy candidate on a
    // representative small player using the manual image-fit fallback.
    await player.goto('about:blank');
    const edited=await home.request.put(url+'/api/manage/frames/'+frame.id,{
      data:{...frame,albums:['demo-landscapes','demo-coast']}
    });
    assert.equal(edited.status(),200);
    await player.route('**/display.js',async route=>{
      const response=await route.fetch();
      const body=(await response.text()).replace("if(!('objectFit' in img.style))","if(true)");
      await route.fulfill({response,body});
    });
    await player.route('**/media/**',route=>
      /\/(dawn|forest)$/.test(route.request().url())?route.abort():route.continue());
    await load();
    await player.waitForSelector('.photo-layer.visible img',{timeout:16000});
    assert.ok((await current()).endsWith('/ocean'));
    const bounds=await player.locator('.photo-layer.visible img').boundingBox();
    assert.ok(bounds.width>0&&bounds.height>0);
    await home.reload();
    await history();
    await photos.first().click();
    const click=name=>home.getByRole('button',{name,exact:true}).click();
    await click('Hide on this frame');
    await click('Undo');
    await home.getByText(/No photos reported/).waitFor();
    await close();
    await card.getByRole('button',{name:/Edit/}).click();
    await click('Timing');
    await home.getByLabel('Balance people and years').check();
    await click('Apply to frame');
    await home.getByText('Changes saved.').waitFor();
    await player.unroute('**/media/**');
    await player.route('**/api/shown/**',route=>route.abort());
    await player.reload();
    const seen=new Set();
    for(let i=0;i<3;i++){
      await player.waitForFunction(urls=>{
        const image=document.querySelector('.photo-layer.visible img');
        return image&&!urls.includes(image.getAttribute('src'));
      },[...seen]);
      seen.add(await current());
      if(i<2)await player.locator('#next').click();
    }
    await card.getByRole('button',{name:/Edit/}).click();
    await click('Timing');
    assert.ok(await home.getByLabel('Balance people and years').isChecked());
    await click('Device');
    await click('Delete frame');
    const modal=home.getByRole('dialog',{name:/Delete.*Demo alpha/});
    await modal.getByText('Cancel').click();
    await click('Delete frame');
    await click('Delete permanently');
    await home.getByText('Frame deleted.').waitFor();
    assert.equal((await home.request.get(url+frame.displayPath)).status(),404);
    assert.deepEqual(errors,[]);
    console.log('PASS mobile history, preview isolation, failed image, reload, navigation and enlargement');
  }finally{
    await browser?.close();
    await new Promise(resolve=>app.close(resolve));
    await rm(dir,{recursive:true,force:true});
  }
})().catch(err=>{console.error(err);process.exitCode=1});
