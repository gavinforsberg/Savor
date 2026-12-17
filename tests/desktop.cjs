const { _electron: electron } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const profile = fs.mkdtempSync(path.resolve('.cache/test-profile-'));
const start = async () => {
 const app=await electron.launch({executablePath:path.resolve(process.env.SAVOR_EXE||'.cache/Savor/Savor.exe'), args:['--user-data-dir='+profile],timeout:18000});
 const page=await app.firstWindow({timeout:12000});
 page.on('pageerror',e=>console.log('page error',e));
 page.setDefaultTimeout(5000);
 await page.waitForSelector('#cards');
 assert.equal(await page.evaluate(()=>!!window.savor),true);
 return {app,page};
};
(async()=>{
 const {app,page}=await start();
 try {
  assert.equal(await page.locator('.card').count(),0);
  await page.waitForSelector('#cards .empty');
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:'dist/v2/Savor-preview.png'});
  await page.click('[data-action=files]');
  await page.screenshot({path:'.cache/files2.png'});
  await page.keyboard.press('Escape');
  await page.locator('#toolbar [data-action=paste]').click();
  await page.fill('#raw','Sample A\nIngredients\n- Item 1\nDirections\n1. Combine items.');
  await page.click('[data-action=parse]');
  await page.click('[data-action=save]');
  await page.waitForSelector('.hero');
  await page.locator('[data-action=favorite]').click();
  await page.waitForSelector('.liked');
  await page.click('[data-action=back]');
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:'.cache/desktop.png'});
  assert.ok(fs.existsSync(path.join(profile,'savor.sqlite3')));
  assert.equal(await page.locator('#saveStatus').textContent(),'Saved locally');
 } finally { await app.close() }
 const recovery=fs.readdirSync(path.join(profile,'Backups'))[0];
 assert.equal(JSON.parse(fs.readFileSync(path.join(profile,'Backups',recovery))).recipes.length,1);
 const next=await start();
 try {
  assert.equal(await next.page.locator('.liked').count(),1);
  assert.equal(await next.page.locator('.open').first().textContent(),'Sample A');
  console.log('Desktop: empty startup, paste, favorite and persistence across relaunch passed');
 } finally { await next.app.close() }
})().catch(e=>{console.error(e);process.exit(1)});
