'use strict';
const { app, BrowserWindow, ipcMain, Menu, dialog, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {openStore}=require('./storage.cjs');

app.setName('Savor');
if (process.platform==='win32') app.setAppUserModelId('app.savor.cookbook');
const testRoot=app.commandLine.getSwitchValue('user-data-dir');
const legacy=testRoot||path.join(app.getPath('appData'),'Savor');
const folder=testRoot||path.join(process.platform==='win32' && process.env.LOCALAPPDATA || app.getPath('appData'),'app.savor.cookbook');
fs.mkdirSync(folder,{recursive:true});
app.setPath('userData',folder);
const home=pathToFileURL(path.join(__dirname,'index.html')).href;
let win,store,revision;
function handle(name,fn) {
  ipcMain.handle(name,(event,...args)=>{
    if(event.senderFrame.url!==home||event.sender!==win?.webContents) throw Error('Invalid request');
    return fn(...args);
  });
}
handle('read',()=>{
  store ||= openStore(folder,path.join(legacy,'cookbook.json'));
  const data=store.load();
  revision=data.revision;
  return data.text;
});
handle('write',text=>{
  if(!store || revision===undefined) throw Error('Open your cookbook first.');
  const saved=store.save(text,revision);
  revision=saved.revision;
  return saved.warning;
});
handle('folder',()=>shell.openPath(folder));
handle('import',async recovery=>{
  const result=await dialog.showOpenDialog(win,{
    title:recovery?'Import recovery copy':'Import cookbook',
    defaultPath:recovery?path.join(folder,'Backups'):app.getPath('documents'),
    filters:[{name:'Savor backup',extensions:['json']}],properties:['openFile']
  });
  if(result.canceled)return null;
  return fs.readFileSync(result.filePaths[0],'utf8');
});
handle('backup',async text=>{
  const result=await dialog.showSaveDialog(win,{
    title:'Export cookbook backup',
    defaultPath:path.join(app.getPath('documents'),'Savor-'+new Date().toISOString().slice(0,10)+'.json'),
    filters:[{name:'Savor backup',extensions:['json']}]
  });
  if(result.canceled)return false;
  if(!/\.json$/i.test(result.filePath))throw Error('Choose a JSON file');
  fs.writeFileSync(result.filePath,text,{encoding:'utf8',flush:true});
  return true;
});
function create() {
  win=new BrowserWindow({
    width:1220,height:840,minWidth:720,minHeight:550,show:false,title:'Savor — Recipe book',
    backgroundColor:'#f6f7f3',icon:path.join(__dirname,'icon.png'),
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false}
  });
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',event=>event.preventDefault());
  win.webContents.on('will-prevent-unload',e=>{
    const choice=dialog.showMessageBoxSync(win,{type:'warning',buttons:['Keep editing','Discard changes'],
      defaultId:0,cancelId:0,message:'Close without saving your changes?'});
    if(choice===1)e.preventDefault();
  });
  win.on('closed',()=>{win=null;store?.close();store=null});
  win.once('ready-to-show',()=>win.show());
  win.loadFile(path.join(__dirname,'index.html'));
}
if(!app.requestSingleInstanceLock())app.quit();
else{
  app.on('second-instance',()=>{if(win?.isMinimized())win.restore();if(win)win.focus();else if(app.isReady())create()});
  app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()});
  app.whenReady().then(()=>{
    session.defaultSession.setPermissionRequestHandler((_web,permission,cb)=>cb(permission==='screen-wake-lock'));
    Menu.setApplicationMenu(process.platform==='darwin'?Menu.buildFromTemplate([{role:'appMenu'},{role:'editMenu'},{label:'View',submenu:[{role:'resetZoom'},{role:'zoomIn'},{role:'zoomOut'},{role:'togglefullscreen'}]},{role:'windowMenu'}]):process.platform==='win32'?Menu.buildFromTemplate([{label:'Help', submenu:[{label:'Check for Updates',click:checkForUpdates}]}]):null);
    create();
    app.on('activate',()=>{if(!win)create()});
  });
}

function checkForUpdates() {
  const updater = path.join(path.dirname(process.execPath), 'Savor.Update.exe');
  const child = require('node:child_process').spawn(updater, [String(process.pid)], {
    detached: true, stdio: 'ignore'
  });
  child.once('error', () => dialog.showErrorBox('Check for Updates', 'Use the packaged Windows release to check for updates.'));
  child.unref();
}
