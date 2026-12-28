const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),{once}=require('node:events');
(async()=>{
 const {createApp}=await import('../src/server.mjs');
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'gallery-smoke-'));
 const password='synthetic-test-password';
 let server,browser;
 async function start(){
  server=createApp({dataDir:dir,adminPassword:password});server.listen(0,'127.0.0.1');await once(server,'listening');
  return 'http://127.0.0.1:'+server.address().port;
 }
 try{
  let url=await start();
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true});
  const page=await browser.newPage({viewport:{width:1280,height:850}});
  page.setDefaultTimeout(6000);const errors=[];page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
  const btn=name=>page.getByRole('button',{name,exact:true});
  const click=name=>btn(name).click();
  const fill=(name,val)=>page.getByLabel(name,{exact:true}).fill(val);
  const checkWidth=async name=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' overflow');};
  async function login(p){await fill('Password',p);await click('Unlock settings');await btn('Settings').waitFor();}
  const profiles=()=>page.evaluate(()=>fetch('/api/manage/frames').then(r=>r.json()));
  const ready=()=>page.locator('article img').nth(1).waitFor();
  await page.goto(url);await login(password);await ready();
  const before=await profiles(),a=before.find(x=>x.id==='alpha');
  await checkWidth('home');await click('Edit Demo alpha');await page.locator('aside img').waitFor();await checkWidth('edit');
  await click('Next photo');await page.getByText(/2 of 2/).waitFor();
  await click('Look');await page.getByLabel('Image fit').selectOption('cover');
  await click('Timing');await fill('Seconds per photo','21');
  await fill('Transition duration (ms)','');
  await page.getByRole('combobox',{name:'Transition',exact:true}).selectOption('cut');await click('Apply to frame');await ready();
  const after=await profiles();
  assert.equal(after.find(x=>x.id==='alpha').interval,21);
  assert.equal(after.find(x=>x.id==='alpha').displayPath,a.displayPath);
  assert.deepEqual(after.find(x=>x.id==='beta'),before.find(x=>x.id==='beta'));
  const display=await browser.newPage({viewport:{width:800,height:480}});
  display.setDefaultTimeout(6000);
  await display.goto(url+a.displayPath);await display.waitForSelector('.photo-layer.visible .fit-cover');
  await display.close();
  await page.setViewportSize({width:375,height:812});await checkWidth('mobile');
  await click('+ New frame');await fill('Frame name','New frame example');
  await page.getByLabel('Copy a look from').selectOption('alpha');
  await click('Choose photos');await page.getByText('Coast',{exact:true}).click();
  await fill('Search albums and people','Person B');await page.getByText('Sample person B').click();
  await checkWidth('create');await click('Create frame');await page.getByLabel('Private display URL').waitFor();
  const child=(await profiles()).find(x=>x.name==='New frame example');
  assert.notEqual(child.displayPath,a.displayPath);assert.equal(child.interval,21);
  assert.deepEqual(child.albums,['demo-coast']);assert.deepEqual(child.people,['demo-person-b']);
  const oldPath=child.displayPath;
  page.once('dialog',d=>d.accept());
  await click('Regenerate URL');
  await page.getByText('Private link replaced.').waitFor();
  assert.equal((await page.request.get(url+oldPath)).status(),404);
  await click('Close');await click('Edit New frame example');await click('Device');
  await page.getByText('Frame enabled').click();await click('Apply to frame');await page.getByText('Frame disabled').waitFor();
  await page.route('**/api/display/**',r=>r.fulfill({status:503,json:{error:'Unavailable'}}));
  await page.reload();await page.getByText('Source unavailable').first().waitFor();
  await page.route('**/api/manage/catalog**',r=>r.fulfill({status:503,json:{error:'Unavailable'}}));
  await click('Edit Demo alpha');await btn('Retry').waitFor();assert.ok(await btn('Apply to frame').isDisabled());
  await page.unroute('**/api/manage/catalog**');await click('Retry');await page.getByText('Landscapes',{exact:true}).waitFor();
  await click('Cancel');await click('Settings');await click('Change password');await checkWidth('settings');
  const next=password+'-2';await fill('Current password',password);await fill('New password',next);await fill('Confirm new password',next);
  await click('Update password');await page.getByText(/Password changed/).waitFor();
  await page.goto('about:blank');await new Promise(r=>server.close(r));url=await start();await page.goto(url);await login(next);
  assert.equal((await profiles()).find(x=>x.id===child.id).enabled,false);
  // Simulate the admin session expiring while the updated gallery is loading.
  await page.getByRole('button',{name:'Pairing'}).first().click();
  await page.route('**/api/session',r=>r.fulfill({json:{authenticated:false,requiresLogin:true}}));
  page.once('dialog',d=>d.accept());
  await click('Regenerate URL');
  await btn('Unlock settings').waitFor();
  assert.equal(await page.locator('dialog[open]').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS desktop, mobile, create, search, pairing, editor, profile isolation, provider failure, password, display, persistence.');
 }finally{await browser?.close();if(server?.listening)await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});