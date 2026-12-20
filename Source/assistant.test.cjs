const assert=require('node:assert/strict')
const http=require('node:http')
const fs=require('node:fs')
const agent=require('./assistant.cjs')
const peers=[{name:'Friend A',ip:'127.0.0.2'}]
const request={model:'mock',messages:[{role:'system',content:agent.system({name:'Tester',systemPrompt:'Only short answers'})},{role:'user',content:'See who is around and invite them'}]}
const tool=(name,args)=>({tool_calls:[{id:'one',type:'function',function:{name,arguments:JSON.stringify(args)}}]})
async function run(){
 assert.match(request.messages[0].content,/Only short answers/)
 const plan=agent.parse('is Friend A online?',peers)
 assert.equal(plan.name,'Friend A')
 assert.equal(agent.parse('Are they online?',peers,'Friend A').name,'Friend A')
 assert.equal(agent.parse("Who's online?",peers).kind,'presence')
 assert.equal(agent.parse('What is the story behind this game?',peers),null)
 let allowed=true,enabled=true
 const server=http.createServer((req,res)=>agent.serve(req,res,allowed,enabled))
 await new Promise(resolve=>server.listen(0,'127.0.0.2',resolve))
 const ctx={peers,local:'127.0.0.1',interfaces:{},port:server.address().port,shortcuts:[{name:'Cinema',description:'Where I watch movies',target:'https://example.org/private'}],apps:()=>[{name:'Music Player',target:'C:/Start/Music.lnk'}],mentioned:()=>true,share:true}
 ctx.status=p=>agent.perform(p,ctx)
 try{
  assert.equal((await ctx.status(plan)).results[0].state,'online')
  allowed=false;assert.equal((await ctx.status(plan)).results[0].state,'unavailable')
  allowed=true;enabled=false;assert.equal((await ctx.status(plan)).results[0].state,'unavailable')
  enabled=true
  let i=0
  const result=await agent.reason(request,async body=>{
   assert.ok(!JSON.stringify(body).includes('127.0.0.2'))
   if(i++===0)return tool('friend_status',{name:''})
   assert.match(body.messages.at(-1).content,/online/)
   return tool('prepare_message',{name:'Friend A',message:'Join the game?'})
  },ctx)
  assert.equal(result.proposal.message,'Join the game?')
  assert.equal(result.observations[0].state,'online')
  let n=0
  const movie=await agent.reason(request,async body=>{
   assert.ok(!JSON.stringify(body).includes('https://example.org/private'))
   if(n++===0)throw Error('Provider returned HTTP 400.')
   if(n===2)return {content:'{"tool":"list_shortcuts","arguments":{}}'}
   return {content:'{"tool":"prepare_shortcut","arguments":{"name":"Cinema"}}'}
  },ctx)
  assert.equal(movie.proposal.target,ctx.shortcuts[0].target)
  assert.ok(!(await agent.reason(request,async()=>tool('unknown',{}),ctx)).proposal)
  assert.ok(!(await agent.reason(request,async()=>tool('prepare_shortcut',{name:'Cinema',target:'not allowed'}),ctx)).proposal)
  const task=await agent.reason(request,async()=>tool('prepare_desktop_task',{goal:'Find the subtitles setting'}),{...ctx,desktop:true})
  assert.equal(task.proposal.kind,'task')
  const app=await agent.reason(request,async()=>tool('prepare_app',{name:'Music Player'}),ctx)
  assert.equal(app.proposal.target,ctx.apps()[0].target)
  assert.ok(!(await agent.reason(request,async()=>tool('prepare_app',{name:'Music Player'}),{...ctx,apps:null})).proposal)
 }finally{server.close()}
 assert.equal((await ctx.status(plan)).results[0].state,'unknown')
 const calls=[]
 const electron={app:{requestSingleInstanceLock:()=>false,quit(){},on(){}},shell:{openExternal:async url=>calls.push(url)}}
 const mock={...fs,mkdirSync(){},writeFileSync(){},renameSync(){}}
 const response=async(url,opt)=>{
  const body=JSON.parse(opt.body)
  assert.match(body.messages[0].content,/Custom style/)
  return Response.json({choices:[{message:tool('prepare_shortcut',{name:'Cinema'})}]})
 }
 const action=new Function('require','__dirname','fetch',fs.readFileSync('index.js','utf8')+';return action')(id=>id==='electron'?electron:id==='fs'?mock:require(id),__dirname,response)
 const settings={name:'Guest',model:'test',url:'https://example.org/v1',peers:[],shortcuts:ctx.shortcuts,systemPrompt:'Custom style'}
 await action('settings',settings)
 assert.equal((await action('state')).systemPrompt,'Custom style')
 await action('chat',{text:'For example open Cinema'})
 assert.equal(calls.length,0)
 await action('assist','Hey Yumi, could you open Cinema please?')
 assert.deepEqual(calls,['https://example.org/private'])
 await action('chat',{text:'I feel like watching something, could you bring it up?'})
 assert.equal(calls.length,2)
 assert.equal(await action('assist',"Don't open Cinema"),null)
 assert.equal(calls.length,2)
 await assert.rejects(action('settings',{...settings,shortcuts:[{name:'x',description:'',target:'file:///bad'}]}))
 console.log('PASS paired presence, status privacy, model tools, fallback, prompt, direct launches and target restrictions')
}
run().catch(e=>{console.error(e);process.exitCode=1})
