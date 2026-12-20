const path=require('node:path'),fs=require('node:fs'),{execFileSync}=require('node:child_process')
function compile(out){
 const folder=path.join(process.env.SystemRoot,'Microsoft.NET','Framework64','v4.0.30319')
 const refs=['System.Web.Extensions.dll','System.Drawing.dll','WPF/WindowsBase.dll','WPF/UIAutomationClient.dll','WPF/UIAutomationTypes.dll']
 fs.mkdirSync(out,{recursive:true})
 execFileSync(path.join(folder,'csc.exe'),['/nologo','/target:exe','/optimize+','/out:'+path.join(out,'YumiWindow.exe'),...refs.map(s=>'/reference:'+path.join(folder,s)),path.join(__dirname,'WindowTools.cs')],{windowsHide:true,stdio:'inherit'})
}
if(require.main===module)compile(path.resolve(__dirname,'../Build/agent'))
module.exports=compile
