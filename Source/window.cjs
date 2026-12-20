'use strict'
const {app,BaseWindow,WebContentsView,Tray,Menu,nativeImage,screen,globalShortcut}=require('electron')
const fs=require('node:fs'),path=require('node:path')
function createShell(root,home,test,stop){
 const file=path.join(home,'private','window.json')
 let stopKey=true,pref={mini:false,size:1},tray,drag,pass=false,mini=false,ready=false,quitting=false
 try{if(!test)Object.assign(pref,JSON.parse(fs.readFileSync(file,'utf8')))}catch{}
 const full=new BaseWindow({title:'Yumi',width:1130,height:756,minWidth:920,minHeight:660,backgroundColor:'#15141d',autoHideMenuBar:true,show:false})
 const small=new BaseWindow({title:'Yumi companion',width:304,height:432,frame:false,resizable:false,transparent:true,backgroundColor:'#00000000',alwaysOnTop:true,skipTaskbar:true,hasShadow:false,show:false})
 const view=new WebContentsView({webPreferences:{preload:path.join(root,'preload.js'),contextIsolation:true,sandbox:true,nodeIntegration:false,backgroundThrottling:false}})
 const wc=view.webContents
 view.setBackgroundColor('#00000000')
 const current=()=>mini?small:full
 function save(){
  if(test)return
  try{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(pref))}catch{}
 }
 function size(){
  const [width,height]=current().getContentSize()
  view.setBounds({x:0,y:0,width,height})
 }
 function position(reset=false){
  const [w,h]=[[234,346],[302,434],[396,556]][pref.size]||[302,434]
  const valid=!reset&&Number.isInteger(pref.x)&&Number.isInteger(pref.y)
  const display=valid?screen.getDisplayNearestPoint({x:pref.x,y:pref.y}):screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const area=display.workArea,width=Math.min(w,area.width),height=Math.min(h,area.height)
  const right=area.x+area.width-width,bottom=area.y+area.height-height
  const x=Math.max(area.x,Math.min(right,valid?pref.x:right-15))
  const y=Math.max(area.y,Math.min(bottom,valid?pref.y:bottom-8))
  small.setBounds({x,y,width,height})
  if(mini)size()
 }
 function status(){return {mini,pass,stopKey,size:pref.size}}
 function notify(){if(ready&&!wc.isDestroyed())wc.send('shell-state',status());menu()}
 function through(on){
  pass=mini&&!!on
  small.setIgnoreMouseEvents(pass,{forward:true});notify()
 }
 function change(next,show=true){
  clearInterval(drag)
  const old=current()
  if(mini!==next){old.contentView.removeChildView(view);mini=next;current().contentView.addChildView(view);old.hide()}
  if(mini)position()
  pref.mini=mini;save();size();through(false)
  if(test){current().setOpacity(0);current().showInactive()}
  if(show&&!test){if(current().isMinimized())current().restore();if(mini)small.showInactive();else full.show()}
  setTimeout(()=>{if(!wc.isDestroyed()){view.setVisible(true);size()}},70)
  return status()
 }
 function toggle(){
  const w=current()
  if(w.isVisible()&&!w.isMinimized()){w.hide();stop();wc.send('suspended')}
  else change(mini)
 }
 function menu(){
  if(!tray)return
  tray.setContextMenu(Menu.buildFromTemplate([
   {label:'Desktop',type:'radio',checked:!mini,click:()=>change(false)},
   {label:'Small companion',type:'radio',checked:mini,click:()=>change(true)},
   {label:'Click through',type:'checkbox',checked:pass,enabled:mini,click:()=>through(!pass)},
   {label:'Move companion here',click:()=>{delete pref.x;delete pref.y;change(true)}},
   {label:'Show or hide',click:toggle},{label:'Stop desktop task',click:()=>stop()},
   {type:'separator'},{label:'Quit Yumi',click:()=>app.quit()}]))
 }
 function command(op){
  if(op==='desktop')return change(false)
  if(op==='mini')return change(true)
  if(op==='hide'&&!test)toggle()
  if(op==='pass'&&mini&&tray)through(!pass)
  if(op==='size'&&mini){pref.size=(pref.size+1)%3;position();save();notify()}
  if(op==='drag'&&mini&&!pass){
   clearInterval(drag)
   const start=screen.getCursorScreenPoint(),[x,y]=small.getPosition()
   const until=Date.now()+15000
   drag=setInterval(()=>{
    if(Date.now()>until)return command('drop')
    const p=screen.getCursorScreenPoint()
    small.setPosition(x+p.x-start.x,y+p.y-start.y,false)
   },16)
  }
  if(op==='drop'&&mini){clearInterval(drag);[pref.x,pref.y]=small.getPosition();position();save()}
  return status()
 }
 full.contentView.addChildView(view);size()
 for(const w of [full,small]){
  w.on('resize',()=>{if(current()===w)size()})
  w.on('close',event=>{if(!quitting){event.preventDefault();setImmediate(()=>app.quit())}})
 }
 screen.on('display-removed',()=>{if(mini)position()})
 screen.on('display-metrics-changed',()=>{if(mini)position()})
 app.on('before-quit',()=>{quitting=true;clearInterval(drag);stop();tray?.destroy();tray=null;if(!wc.isDestroyed())wc.close()})
 if(!test){
  const pixels=Buffer.alloc(32*32*4)
  for(let y=0;y<32;y++)for(let x=0;x<32;x++){
   if(Math.hypot(x-15.5,y-15.5)>15.8)continue
   const mark=y>=7&&y<=24&&Math.abs(Math.abs(x-15.5)-Math.max(0,16-y)*.77)<2.1
   pixels.set(mark?[48,26,38,255]:[255,177,208,255],(y*32+x)*4)
  }
  tray=new Tray(nativeImage.createFromBitmap(pixels,{width:32,height:32}));tray.setToolTip('Yumi');tray.on('click',()=>change(false))
  app.on('second-instance',()=>change(false))
  for(const [key,fn] of [['Y',toggle],['F8',()=>change(!mini)],['F9',()=>through(!pass)],['F12',()=>{stop();through(false);wc.send('suspended')}]])
   if(!globalShortcut.register('CommandOrControl+Shift+'+key,fn)&&key==='F12')stopKey=false
 }
 return {full,small,wc,command,current,start:()=>{ready=true;change(!!pref.mini)},reveal:()=>change(false)}
}
module.exports={createShell}
