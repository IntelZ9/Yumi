// Only explicit user requests can address a message. Neither AI output nor peer text is parsed.
function friendIntent(input,peers){
 const text=input.trim().replace(/^(?:hey[,\s]+)?yumi[,\s.!]+/i,'').replace(/^(?:(?:can|could|would) you\s+)?(?:please\s+)?/i,'')
 const command=text.replace(/^let\s+(.+?)\s+know\s+/i,"tell $1 ")
 const match=command.match(/^(?:send (?:a )?(?:message|text)(?: to)?\s+|(?:tell|message|text|dm|send|reply to|ask)\s+|@)([\s\S]+)$/i)
 if(!match)return null
 const rest=match[1].trim()
 const fold=s=>s.toLowerCase()
 const hits=peers.filter(p=>p.ip&&p.name&&fold(rest).startsWith(fold(p.name))&&/^(?:$|[\s,:.!?])/u.test(rest.slice(p.name.length))).sort((a,b)=>b.name.length-a.name.length)
 if(!hits.length){
  if(/^(?:@|send (?:a )?(?:message|text) to |dm |message |text |reply to )/i.test(text))
   return {error:'I couldn’t match that friend. Check their name in Peers.'}
  return null
 }
 const peer=hits[0]
 if(hits[1]?.name.length===peer.name.length)return {error:'Give those friends different names in Settings first.'}
 const message=rest.slice(peer.name.length).replace(/^[\s,:.!-]+/,'').replace(/^(?:a (?:message|text)\s+)?(?:saying|that says)[,:]?\s+/i,'').trim()
 if(!message||message==='?')return {error:'What should I tell '+peer.name+'? Try “Tell '+peer.name+' I’ll be there soon.”'}
 if(message.length>800)return {error:'Keep the message under 801 characters.'}
 return {ip:peer.ip,name:peer.name,message}
}
if(typeof module!=='undefined')module.exports=friendIntent
