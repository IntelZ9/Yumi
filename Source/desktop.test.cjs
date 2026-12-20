const assert=require('node:assert/strict')
const {controller,plan,provider,checkStep}=require('./desktop.cjs')
const {setTimeout:pause}=require('node:timers/promises')
const config=()=>({model:'demo',url:'https://example.test/v1',key:'test-only'})
const windowData={title:'Test',controls:[{name:'Option',type:'checkbox',ops:['toggle'],key:'private-control-key'}],texts:['sample'],image:'mockimage'}
async function test(){
 assert.throws(()=>provider('http://example.test'))
 assert.equal(provider('https://example.test/v1'),'https://example.test/v1/chat/completions')
 for(const cmd of [{action:'shell',id:0},{action:'toggle',id:123},{action:'invoke',id:0}])assert.throws(()=>checkStep(cmd,windowData))
 let payload
 const original=global.fetch
 try{
  global.fetch=async (url,options)=>{
   assert.equal(url,'https://example.test/v1/chat/completions')
   assert.equal(options.headers.Authorization,'Bearer test-only')
   payload=options.body
   assert.equal(options.redirect,'error')
   assert.ok(!payload.includes('private-control-key'))
   return Response.json({choices:[{message:{content:'{"action":"toggle","id":0}'}}]})
  }
  for(const image of [false,true]){
   const result=await plan({goal:'turn on',log:[],image},windowData,config(),new AbortController().signal)
   assert.equal(result.action,'toggle')
   assert.equal(payload.includes('mockimage'),image)
  }
 }finally{global.fetch=original}
 let actions=0,events=[]
 const access=async({action,id,key})=>{
  if(action==='list')return [{id:'demo',title:'Test'}]
  assert.equal(id,'demo')
  if(action==='read')return {...windowData,texts:[String(actions)]}
  assert.equal(action,'toggle');assert.equal(key,'private-control-key');actions++;return {ok:true}
 }
 const planner=async()=>actions?{action:'done',summary:'Confirmed'}:{action:'toggle',id:0}
 const tool=controller({notify:e=>events.push(e),access,planner,config,browser:{list:()=>[]}})
 await tool.handle('list')
 const start=mode=>tool.handle('start',{id:'demo',goal:'enable option',mode,max:2})
 await assert.rejects(tool.handle('start',{id:'different',goal:'invalid'}))
 await start('observe');await pause(15)
 assert.equal(actions,0);assert.equal(events.at(-1).state,'end')
 await start('review');await pause(15)
 const expired=events.at(-1).id
 tool.stop()
 await assert.rejects(tool.handle('approve',expired))
 assert.equal(actions,0)
 await start('guided');await pause(15)
 const id=events.at(-1).id
 assert.ok(id);assert.equal(actions,0)
 await tool.handle('approve',id)
 await assert.rejects(tool.handle('approve',id))
 await pause(960)
 assert.equal(actions,1);assert.equal(events.at(-1).text,'Confirmed')
 console.log('PASS custom provider payload, image opt-in, scope, cancellation, preview, approval and verification')
}
test().catch(e=>{console.error(e);process.exitCode=1})
