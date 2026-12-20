const assert=require('node:assert/strict')
const {controller,plan,provider,checkStep}=require('./desktop.cjs')
const {setTimeout:pause}=require('node:timers/promises')
const config=()=>({model:'demo',url:'https://example.test/v1',key:'test-only'})
const windowData={title:'Test',controls:[{name:'Subtitles',type:'checkbox',ops:['toggle'],key:'private-control-key'}],texts:['sample'],image:'mockimage'}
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
 let decisions=0
 const planner=async()=>{decisions++;return actions?{action:'done',summary:'Confirmed'}:{action:'toggle',id:0}}
 const opts={notify:e=>events.push(e),access,planner,config:()=>({...config(),enabled:true}),browser:{list:()=>[]}}
 const tool=controller(opts)
 assert.match(await tool.run('Enable subtitles in Another'),/visible/)
 assert.match(await controller({...opts,config}).run('Enable subtitles in Test'),/Enable window/)
 assert.match(await controller({...opts,access:async()=>[{title:'Test',id:'a'},{title:'Test',id:'b'}]}).run('Enable subtitles in Test'),/Which window/)
 assert.equal(decisions,0)
 const delayed=controller({...opts,planner:async()=>{await pause(40);return planner()}})
 const task=delayed.run('Enable subtitles in Test')
 await pause(5);delayed.stop()
 assert.equal(await task,'Stopped.')
 await pause(60)
 assert.match(await tool.run('Open Test preferences'),/leave this/)
 assert.equal(actions,0)
 assert.equal(await tool.run('Enable subtitles in Test'),'Confirmed')
 assert.equal(actions,1);assert.equal(events.at(-1).state,'end')
 const {routine}=require('./desktop.cjs')
 for(const name of ['Delete','Send','Pay','Run','Install'])assert.equal(routine({cmd:{action:'invoke'}},{name,type:'Button'},name),false)
 console.log('PASS provider payload, image opt-in, window scope, cancellation, automatic steps and verification')
}
test().catch(e=>{console.error(e);process.exitCode=1})
