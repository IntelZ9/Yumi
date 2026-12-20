const assert=require('node:assert/strict')
const fs=require('node:fs')
const {web,memory}=require('./actions.cjs')
const calls=[],requests=[]
let response,draft
const electron={app:{requestSingleInstanceLock:()=>false,quit(){},on(){}},shell:{openExternal:async url=>calls.push(url)}}
const mock={...fs,mkdirSync(){},writeFileSync(){},renameSync(){}}
const api=async(url,opt)=>{
 requests.push(JSON.parse(opt.body))
 return Response.json({choices:[{message:response}]})
}
const note={get:()=>draft,recent:()=>true,stop(){},reset(){draft=undefined},write:async text=>{draft=text;return 'Updated.'}}
const action=new Function('require','__dirname','fetch','fake',fs.readFileSync('index.js','utf8')+';notes=fake;return action')(id=>id==='electron'?electron:id==='fs'?mock:require(id),__dirname,api,note)
const say=async text=>(await action('assist',text))||action('chat',{text})
const tool=(name,args)=>({id:'id',type:'function',function:{name,arguments:JSON.stringify(args)}})
const settings={name:'Guest',model:'test',url:'https://example.org/v1',peers:[],shortcuts:[{name:'Studio',description:'',target:'https://example.org/Studio'},{name:'Game',description:'',target:'https://example.org/Game'}]}
async function run(){
 for(const url of ['javascript:1','file:///c:/','http://example.org','https://user:pw@example.org','example.org and bad'])assert.equal(web(url),undefined)
 const state={}
 memory(state,'Remind me to finish editing')
 const restored=JSON.parse(JSON.stringify(state))
 assert.equal(memory(restored,'What do I need to do today?'),'finish editing')
 memory(restored,'Mark done finish editing')
 assert.equal(restored.memories.length,0)
 await action('settings',settings)
 await say('Remember my channel is https://example.org/MyChannel')
 await say('Pull up my channel')
 await say('Open example.org/One and example.com/Two')
 assert.deepEqual(calls,['https://example.org/MyChannel','https://example.org/One','https://example.com/Two'])
 await say('Remember my streaming setup is Studio and Game')
 await say('Start my streaming setup')
 assert.deepEqual(calls.slice(-2),settings.shortcuts.map(s=>s.target))
 await say('Open Notepad and type Hello')
 await say('Add a line World')
 assert.equal(draft,'Hello\nWorld')
 await say('Replace World with Earth')
 assert.equal(draft,'Hello\nEarth')
 await say('Remove the last line')
 assert.equal(draft,'Hello')
 assert.equal(requests.length,0)
 await say('Remember that I like lavender')
 response={tool_calls:[tool('write_draft',{mode:'revise',text:'Hi there!'})]}
 await say('Make it friendlier')
 assert.equal(draft,'Hi there!')
 assert.match(requests.at(-1).messages[0].content,/Hello/)
 assert.doesNotMatch(JSON.stringify(requests),/lavender|MyChannel/)
 await action('settings',{...settings,shareMemory:true})
 response={tool_calls:[tool('workspace',{names:'Studio|Missing',draft:''})]}
 await say('I want to stream')
 assert.equal(calls.length,5)
 assert.match(requests.at(-1).messages[0].content,/lavender/)
 assert.doesNotMatch(JSON.stringify(requests),/MyChannel/)
 response={tool_calls:[tool('prepare_shortcut',{name:'Game'}),tool('prepare_shortcut',{name:'Studio'})]}
 await say('I am going to stream')
 assert.equal(calls.length,7)
 await say('For example open Studio')
 assert.equal(calls.length,7)
 response={content:JSON.stringify({tool:'workspace',arguments:{names:'Game|Studio',draft:'My plan'}})}
 await say('Open my streaming setup and draft a plan')
 assert.equal(draft,'My plan')
 assert.equal(calls.length,9)
 response={tool_calls:[tool('prepare_shortcut',{name:'Studio'}),tool('write_draft',{mode:'new',text:'Shopping list'})]}
 await say('Open Studio and write a new draft')
 assert.equal(draft,'Shopping list')
 assert.equal(calls.length,10)
 await say('Forget my channel')
 assert.ok(!(await action('state')).memories.some(m=>m.name==='channel'))
 console.log('PASS saved sites, group validation, multi-tool launch, local edits, model revisions, task persistence and privacy')
}
run().catch(e=>{console.error(e);process.exitCode=1})
