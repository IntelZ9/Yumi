'use strict'
// This fixed function runs in an isolated world. Model output never becomes script.
function page(cmd){
 const visible=el=>{
  const r=el.getBoundingClientRect(),css=getComputedStyle(el)
  return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.left<innerWidth&&r.right>0&&css.visibility!=='hidden'&&css.display!=='none'
 }
 if(Array.from(document.querySelectorAll('input[type=password],input[autocomplete^=cc-],input[autocomplete=one-time-code]')).some(visible))throw Error('Private view')
 const elements=Array.from(document.querySelectorAll('a[href],button,[role=button],[role=tab],input[type=search],input[type=checkbox],summary')).filter(el=>visible(el)&&!el.disabled).slice(0,100)
 const controls=elements.map((el,i)=>{
  const name=(el.ariaLabel||el.innerText||el.title||el.placeholder||el.name||'').trim().slice(0,120)
  const type=el.getAttribute('role')||el.type||el.tagName
  const state=el.type==='checkbox'?String(el.checked):el.getAttribute('aria-selected')||''
  const key=JSON.stringify([location.href,i,el.id,name,type,el.href||'',state])
  return {key,name,type,state,ops:el.type==='search'?['fill']:['invoke']}
 })
 controls.push({key:JSON.stringify([location.href,'screen',scrollY]),name:'Page',type:'Page',ops:['up','down']})
 if(cmd.action==='read')return {title:document.title,controls,texts:(document.body.innerText||'').slice(0,3000).split('\n').filter(Boolean).slice(0,75)}
 const i=controls.findIndex(c=>c.key===cmd.key&&c.ops.includes(cmd.action))
 if(i<0)throw Error('Page changed')
 if(cmd.action==='up'||cmd.action==='down'){scrollBy(0,innerHeight*(cmd.action==='down'?.8:-.8));return {ok:true}}
 const el=elements[i]
 if(cmd.action==='fill'){
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,cmd.text)
  el.dispatchEvent(new Event('input',{bubbles:true}))
 }else el.click()
 return {ok:true}
}
function browser(){
 const {BrowserWindow,session}=require('electron')
 let current
 async function open(address){
  const u=new URL(address)
  if(u.protocol!=='https:'||u.username||u.password)throw Error('Enter an HTTPS page.')
  if(current&&!current.isDestroyed())current.destroy()
  const sandbox=session.fromPartition('yumi-task-'+require('node:crypto').randomUUID())
  sandbox.setPermissionRequestHandler((wc,p,cb)=>cb(false))
  sandbox.setPermissionCheckHandler(()=>false)
  sandbox.on('will-download',event=>event.preventDefault())
  const w=current=new BrowserWindow({width:980,height:740,autoHideMenuBar:true,webPreferences:{session:sandbox,sandbox:true,nodeIntegration:false,contextIsolation:true,webSecurity:true,devTools:false}})
  w.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  for(const name of ['will-navigate','will-redirect'])w.webContents.on(name,(event,url)=>{if(!(event.url||url||'').startsWith('https://'))event.preventDefault()})
  await w.loadURL(u.href).catch(()=>{throw Error('I couldn’t open that page.')})
  return 'browser-'+w.id
 }
 function list(){return current&&!current.isDestroyed()?[{id:'browser-'+current.id,title:'Private task browser'}]:[]}
 async function access(id,cmd){
  const w=current
  if(!w||w.isDestroyed()||id!=='browser-'+w.id||!w.webContents.getURL().startsWith('https://'))throw Error('Open an HTTPS page in the task browser first.')
  const wc=w.webContents
  const before=wc.getURL()
  const data=await wc.executeJavaScriptInIsolatedWorld(911,[{code:'('+page.toString()+')('+JSON.stringify(cmd)+')'}]).catch(()=>{throw Error('The page changed or contains private fields. Review it manually.')})
  if(cmd.action==='read'){
   data.title=new URL(before).hostname+' · '+data.title
   if(cmd.image){
   try{data.image=(await wc.capturePage()).resize({width:1100}).toJPEG(78).toString('base64')}
   catch{
    const id=String(w.getNativeWindowHandle().readUInt32LE(0))
    data.image=(await require('./desktop.cjs').native({action:'browserImage',id})).image
   }
  }
   if(before!==wc.getURL())throw Error('The page changed. Start again.')
  }
  return data
 }
 return {open,list,access,close:()=>{if(current&&!current.isDestroyed())current.destroy()}}
}
module.exports={browser,page}
