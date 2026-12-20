'use strict'
const fs=require('node:fs'),path=require('node:path')
const {randomBytes}=require('node:crypto')
const {spawn}=require('node:child_process')
const {native}=require('./desktop.cjs')
const {setTimeout:pause}=require('node:timers/promises')
const clean=s=>s.trim().toLowerCase().replace(/[.?!]+$/,'')
function web(text){
 const urls=text.split(/\s*(?:, | and | & )\s*/i)
 if(urls.length>5)return
 const pages=[]
 for(const raw of urls){
  if(!/^(?:https:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s]*)?$/i.test(raw))return
  let url
  try{url=new URL(/^https:/i.test(raw)?raw:'https://'+raw)}catch{return}
  if(url.username||url.password)return
  pages.push({name:url.hostname,target:url.href})
 }
 return pages
}
function memory(state,text){
 const list=state.memories||[]
 const input=text.trim().replace(/^(?:hey[,\s]+)?yumi[,\s.!]+/i,'').replace(/^(?:(?:can|could|would) you )?(?:please )?/i,'')
 const add=input.match(/^(remember(?: that)?|add to (?:my )?(?:to-do list|tasks)|remind me to|make a note that)[,: ]+(.+)/i)
 if(add){
  let value=add[2].trim()
  if(!value||value.length>350||/\b(password|passcode|secret|api key|token|pin)\b/i.test(value))return 'Keep memories short and leave out secrets.'
  const link=value.match(/^(?:my )?(.{1,60}?) (?:is|=) (https:\/\/\S+)$/i)
  const page=link&&web(link[2].replace(/[.]$/,''))?.[0]
  const group=value.match(/^my (.{0,50}(?:setup|group|workspace|routine)) (?:is|=) (.+(?: and |, ).+)/i)
  const item=group&&!page?{value:group[1]+' = '+group[2],group:group[2].split(/, | and /i)}:page?{name:link[1],target:page.target,value:link[1]}:{value,task:/^(add|remind)/i.test(add[1])}
  if(item.group?.length>5)return 'Use at most five apps in a group.'
  const keep=list.filter(x=>clean(x.value.split(' = ')[0])!==clean(item.value.split(' = ')[0]))
  if(keep.length>=60)return 'My list is full. Ask me to forget an item first.'
  state.memories=[...keep,item]
  return item.group?'Saved your '+group[1]+'.':page?'I’ll remember your '+item.name+'.':item.task?'Added to your task list.':'I’ll remember that.'
 }
 const forget=input.match(/^(?:forget(?: that)?|mark (?:as )?done|remove from my tasks) (.+)/i)
 if(forget){
  const key=clean(forget[1])
  const matches=list.filter(x=>clean(x.value)===key||clean(x.value.split(' = ')[0])===key.replace(/^my /,''))
  if(matches.length!==1)return 'Which item? Use the wording from my memory list.'
  state.memories=list.filter(x=>x!==matches[0])
  return 'Removed.'
 }
 const cmd=clean(input)
 if(/^(?:what do you remember(?: about me)?|show (?:my |your )?memories|list memories)$/.test(cmd))return list.map(x=>x.value).join('\n')||'I haven’t saved anything yet.'
 if(/^(?:what(?: do i (?:need|have) to do| is on my (?:list|agenda)|’s on my list|'s on my list)(?: today)?|(?:show|list|read)(?: me)? my (?:tasks|to-do list)|remind me what i (?:need|have) to do(?: today)?)$/.test(cmd))return list.filter(x=>x.task).map(x=>x.value).join('\n')||'Your task list is empty.'
}
function drafts(dir,notify,access=native){
 let current=null,active=null,slow=false
 function stop(){active?.abort()}
 async function write(text,fresh=false){
  if(active)throw Error('I’m already writing.')
  if(typeof text!=='string'||text.length>6000||/[\0-\x08\x0b\x0c\x0e-\x1f]/.test(text))throw Error('Keep the draft under 6,001 characters.')
  text=text.replace(/\r\n?/g,'\n')
  const abort=active=new AbortController(),signal=abort.signal
  notify({state:'working'})
  try{
   if(fresh||!current){
    const key='Yumi-'+randomBytes(6).toString('hex')
    fs.mkdirSync(dir,{recursive:true})
    const file=path.join(dir,key+'.txt')
    fs.writeFileSync(file,'',{flag:'wx'})
    const proc=spawn(path.join(process.env.SystemRoot,'System32','notepad.exe'),[file],{stdio:'ignore',detached:true})
    await new Promise((ok,fail)=>{proc.once('spawn',ok);proc.once('error',fail)})
    proc.unref()
    let found
    for(let i=0;i<20&&!found;i++){
     await pause(180,null,{signal})
     found=(await access({action:'list'},signal)).find(w=>w.app?.toLowerCase()==='notepad'&&w.title.includes(key))
    }
    if(!found)return 'I couldn’t locate the new Notepad tab.'
    current={key,id:found.id,text:''}
   }
   const d=current
   await access({action:'draft',key:d.key,id:d.id,before:d.text,text,slow},signal)
   if(text!==d.text)d.previous=d.text
   d.text=text;d.at=Date.now()
   return text?'Updated the draft in Notepad.':'Notepad is ready.'
  }catch(e){return signal.aborted?'Stopped.':e.message.includes('draft changed')?e.message:'I couldn’t edit that draft. Keep its Notepad tab visible or ask for a new draft.'}
  finally{active=null;notify({state:'end'})}
 }
 return {write,stop,speed:value=>{slow=value},recent:()=>!!current&&Date.now()-current.at<300000,undo:()=>current?.previous===undefined?'There’s no previous edit.':write(current.previous),get:()=>current?.text,reset:()=>{stop();current=null}}
}
module.exports={drafts,web,memory}
