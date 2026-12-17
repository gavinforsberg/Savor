// Smoke-test the desktop app with isolated data and redirected native file pickers.
const { _electron: electron } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const profile = fs.mkdtempSync(path.resolve('.cache/ui-'));
const backupFile=path.join(profile,'backup.json'), inputFile=path.join(profile,'incoming.json');
async function run(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  const find = selector => page.locator(selector);
  const click = (action, scope = '') => find(scope + ' [data-action="' + action + '"]').click();
  const total = async n => page.waitForFunction(n => parseInt(document.querySelector('#total')?.textContent) === n, n);
  const heading = async name => page.getByRole('heading', {name, exact: true, level: 1}).waitFor();
  const close = () => find('dialog').waitFor({ state: 'hidden' });
  const choose = async (action, file) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click(action)]);
    await chooser.setFiles(file);
  };
  const openRecipe = name => page.getByRole('button', {name, exact: true}).click();

  await find('#cards .empty').waitFor();
  await total(0);
  assert.equal(await find('.card').count(), 0);

  // Create disposable examples through the editor, starting with a new profile.
  for (const [name, category, item] of [
    ['Sample A', 'Group A', 'Item one'],
    ['Sample B', 'Group B', 'Item two']
  ]) {
    await click('new', '#toolbar');
    await find('#title').fill(name);
    await find('#category').fill(category);
    await find('#ing').fill(item);
    await click('save');
    await heading(name);
    assert.equal(await find('[data-action="cook"]').count(), 0);
    await click('back');
  }
  await total(2);
  await find('#categoryFilter').selectOption('Group B');
  await total(1);
  assert.equal(await find('button.open').textContent(), 'Sample B');
  await click('all', 'nav');
  await total(2);
  await click('rows');
  await find('#cards.rows').waitFor();
  await find('#sort').selectOption('az');
  assert.equal(await find('button.open').first().textContent(), 'Sample A');
  await find('#query').fill('Item two');
  await total(1);
  assert.equal(await find('button.open').textContent(), 'Sample B');
  await find('#query').fill('zzzzzzz');
  await total(0);
  await click('clear');
  await click('grid');
  await total(2);
  console.log('Empty startup, creation, categories, layouts, search and sort passed');

  await click('new');
  await click('save');
  assert.match(await find('#hint').textContent(), /name/i);
  await find('#title').fill('Draft');
  await click('save');
  assert.match(await find('#hint').textContent(), /ingredient/i);
  await page.keyboard.press('Escape');
  await click('continue');
  assert.equal(await find('#title').inputValue(), 'Draft');
  await click('cancel', 'footer');
  await click('discard');
  await close();

  const title = 'Sample C & D';
  const raw = 'Sample C & D:\nIngredients\n- Item 1\n- Item 2\nInstructions\n1. Combine items.\n2. Set aside.\nSource: https://example.org/sample';
  await click('paste');
  await find('#raw').fill(raw);
  await click('parse');
  assert.equal(await find('#title').inputValue(), title);
  assert.equal(await find('#ing').inputValue(), 'Item 1\nItem 2');
  assert.equal(await find('#directions').inputValue(), 'Combine items.\nSet aside.');
  assert.equal(await find('#source').inputValue(), 'https://example.org/sample');
  await find('#category').fill('Group C');
  await find('#notes').fill('<b>Optional</b>');
  await choose('choose', path.resolve(__dirname, '../icon.png'));
  await find('#preview img').waitFor();
  await click('save');
  await heading(title);
  assert.equal(await find('.notes p').textContent(), '<b>Optional</b>');
  assert.equal(await find('.notes b').count(), 0);
  await click('favorite');
  await find('.liked').waitFor();
  await page.reload();
  await total(3);
  await click('favorites');
  await total(1);
  await openRecipe(title);
  await find('.hero .photo img').waitFor();
  console.log('Validation, unsaved changes, paste, photo, save, reload, favorites passed');

  await find('.ingredients label').first().click();
  await click('cook');
  assert.equal(await find('.bigstep p').textContent(), 'Combine items.');
  await click('next');
  assert.equal(await find('.bigstep p').textContent(), 'Set aside.');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await find('.bigstep p').textContent(), 'Combine items.');
  await page.keyboard.press('ArrowRight');
  await openRecipe('Finish');
  await heading(title);
  assert.equal(await find('.ingredients input:checked').count(), 1);
  await click('basket');
  assert.equal(await find('dialog input:checked').count(), 1);
  await click('addSelected');
  await close();
  await click('basket');
  await click('addSelected');
  assert.match(await find('#hint').textContent(), /already/i);
  await click('cancel', 'footer');
  await click('list', 'nav');
  await total(1);
  assert.equal(await find('.shoppingItems label').textContent(), 'Item 2');
  await find('#addItem input').fill('Item 3');
  await find('#addItem input').press('Enter');
  await total(2);
  await find('.shoppingItems label').filter({hasText:'Item 3'}).click();
  await total(1);
  await click('removeDone');
  await find('.shoppingItems label').filter({hasText:'Item 3'}).waitFor({state:'detached'});
  assert.equal(await find('.shoppingItems label').count(), 1);
  console.log('Cook mode, checklists, shopping, deduplication passed');

  await click('files');
  await click('export');
  await find('#toast').filter({hasText:'Backup exported'}).waitFor();
  const data = JSON.parse(fs.readFileSync(backupFile));
  assert.equal(data.recipes.length, 3);
  assert.equal(data.list[0].text, 'Item 2');
  await click('favorites');
  await openRecipe(title);
  await click('edit');
  await find('#title').fill('Edited sample');
  await click('removePhoto');
  await click('save');
  await heading('Edited sample');
  assert.equal(await find('.hero .photo img').count(), 0);
  await click('delete');
  await click('confirmDelete');
  await close();
  await click('all', 'nav');
  await total(2);
  fs.writeFileSync(inputFile,'{}');
  await click('files');await click('import');
  await find('#toast').filter({hasText:/valid/i}).waitFor();
  await total(2);
  fs.copyFileSync(backupFile,inputFile);
  await click('files');await click('import');await click('merge');await total(3);
  await click('files');await click('recover');await click('replace');await click('restore');
  await close();
  await total(3);
  await page.reload();
  await total(3);
  await click('favorites');
  await total(1);
  await openRecipe(title);
  await find('.hero .photo img').waitFor();
  await click('list', 'nav');
  await total(1);
  assert.equal(await find('.shoppingItems label').textContent(), 'Item 2');
  assert.deepEqual(errors, []);
  console.log('Backup, edit, delete, invalid backup rejection, restore and persistence passed');
}


(async()=>{
 const app=await electron.launch({executablePath:path.resolve(process.env.SAVOR_EXE||'.cache/Savor/Savor.exe'),args:['--user-data-dir='+profile]});
 try{
  const page=await app.firstWindow();
  await app.evaluate(({dialog},[file,input])=>{
    dialog.showSaveDialog=async()=>({canceled:false,filePath:file});
    dialog.showOpenDialog=async()=>({canceled:false,filePaths:[input]});
    dialog.showMessageBoxSync=()=>1;
  },[backupFile,inputFile]);
  page.setDefaultTimeout(6500);await run(page);
 }finally{await app.close()}
})().catch(e=>{console.error(e);process.exit(1)});
