const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('savor',{
  read:()=>ipcRenderer.invoke('read'),
  write:text=>ipcRenderer.invoke('write',text),
  backup:text=>ipcRenderer.invoke('backup',text),
  import:recovery=>ipcRenderer.invoke('import',recovery),
  folder:()=>ipcRenderer.invoke('folder')
});
