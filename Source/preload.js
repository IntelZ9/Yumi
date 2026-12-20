const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('bridge',{onTask:fn=>ipcRenderer.on('task-event',(_,v)=>fn(v)),onMode:fn=>ipcRenderer.on('shell-state',(_,v)=>fn(v)),onSuspend:fn=>ipcRenderer.on('suspended',()=>fn()),delta:fn=>ipcRenderer.on('reply-part',(_,s)=>fn(s)),run:(op,data)=>ipcRenderer.invoke('yumi',op,data),receive:fn=>ipcRenderer.on('incoming',(_,a)=>fn(a))})
let interacted=false
function active(){ if(!interacted){interacted=true;ipcRenderer.send('yumi-active')} }
for (const type of ['pointerdown','keydown','wheel']) window.addEventListener(type,active,{capture:true,once:true})
ipcRenderer.on('update-status',(_,text)=>{
  const status=document.getElementById('updateStatus')
  if(status) status.textContent=text
})
