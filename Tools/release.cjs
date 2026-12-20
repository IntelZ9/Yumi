const fs=require('fs'),path=require('path'),{build,Platform,Arch}=require('electron-builder')
const {Resvg}=require('@resvg/resvg-js')
const src=path.resolve(__dirname,'../Source'),out=path.resolve(__dirname,'../Build'),stage=path.join(out,'package'),assets=path.join(out,'assets')
const files=['actions.cjs','desktop.cjs','browser.cjs','window.cjs','assistant.cjs','network.cjs','friend-intent.js','index.html','index.js','preload.js','ui.js','studio.css','viewer.js','sound-panel.js','yumi-input.js','local-speech.cjs','yumi.webp']
const pkg=JSON.parse(fs.readFileSync(path.join(src,'package.json')))
const ico=path.join(__dirname,'Yumi.ico')
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
<defs><linearGradient id="a" x2="0.7" y2="1"><stop stop-color="#403455"/><stop offset="1" stop-color="#17131f"/></linearGradient><linearGradient id="b" x2=".5" y2="1"><stop stop-color="#f8eeff"/><stop offset="1" stop-color="#ba96ff"/></linearGradient></defs>
<rect x="7" y="7" width="242" height="242" rx="66" fill="url(#a)" stroke="#ae8ee0" stroke-width="6"/>
<path d="M58 67Q66 58 79 64L122 125L163 66Q170 59 184 64Q198 71 189 88L140 156V192Q139 207 122 207Q104 206 104 192V156L54 87Q48 76 58 67Z" fill="url(#b)"/>
<path d="M191 132Q195 159 218 161Q195 166 191 190Q187 166 164 161Q187 158 191 132Z" fill="#ffb5d5"/></svg>`
async function release(){
 const convert=(await import('png-to-ico')).default
 const icons=[256,128,64,48,32,24,16].map(width=>new Resvg(svg,{fitTo:{mode:'width',value:width}}).render().asPng())
 fs.writeFileSync(ico,await convert(icons))
 for(const p of [stage,assets]){fs.rmSync(p,{recursive:true,force:true});fs.mkdirSync(p,{recursive:true})}
 require('./compile.cjs')(assets)
 for(const n of files)fs.copyFileSync(path.join(src,n),path.join(stage,n))
 const app={name:'yumi',productName:'Yumi',description:pkg.description,author:'Yumi Project',version:process.env.YUMI_VERSION || pkg.version,main:'index.js',private:true}
 fs.writeFileSync(path.join(stage,'package.json'),JSON.stringify(app))
 for(const n of files.filter(n=>!n.endsWith('webp'))){
  const code=fs.readFileSync(path.join(stage,n),'utf8')
  if(/[a-z]:\\Users\\|sk-[a-zA-Z0-9]{16,}|github_pat_|ghp_[A-Za-z0-9]{20,}/i.test(code))throw Error('Local data in '+n)
 }
 const esbuild=require(path.join(src,'node_modules/esbuild'))
 const bundle=await esbuild.build({absWorkingDir:src,entryPoints:['updates.cjs'],outfile:path.join(stage,'updates.cjs'),bundle:true,external:['electron'],platform:'node',metafile:true})
 const ws='stt/b5907/Release'
 const binaries=fs.readdirSync(path.join(src,ws)).filter(f=>/^(?:ggml[-\w]*\.dll|whisper\.dll|whisper-cli\.exe)$/i.test(f))
 for(const n of ['stt/ggml-base.en.bin','stt/ggml-silero-v6.2.0.bin',...binaries.map(f=>ws+'/'+f)]){
  fs.mkdirSync(path.dirname(path.join(assets,n)),{recursive:true})
  fs.copyFileSync(path.join(src,n),path.join(assets,n))
 }
 const licenses=path.join(assets,'Notices')
 fs.cpSync(path.join(__dirname,'Notices'),licenses,{recursive:true})
 for (const dir of new Set(Object.keys(bundle.metafile.inputs).map(k=>k.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//)?.[1]).filter(Boolean))) {
  const folder=path.join(src,dir), name=dir.replace(/[^\w.-]/g,'_')
  for(const n of fs.readdirSync(folder).filter(n=>/^(license|licence|copying)(\.|$)/i.test(n))) fs.copyFileSync(path.join(folder,n),path.join(licenses,name+'-'+n+'.txt'))
 }
 for(const name of ['three','@pixiv/three-vrm'])fs.copyFileSync(path.join(src,'node_modules',name,'LICENSE'),path.join(licenses,path.basename(name)+'.txt'))
 const version=fs.readFileSync(path.join(src,'node_modules/electron/dist/version'),'utf8').trim()
 process.env.CSC_IDENTITY_AUTO_DISCOVERY='false'
 const results=await build({publish:'never',projectDir:stage,targets:Platform.WINDOWS.createTarget(['nsis'],Arch.x64),config:{
  appId:'com.yumi.companion',productName:'Yumi',electronVersion:version,electronDist:path.join(src,'node_modules/electron/dist'),
  directories:{output:path.join(out,'dist'),buildResources:__dirname},npmRebuild:false,asar:true,
  files:files.concat('package.json','updates.cjs'),extraResources:[{from:assets,to:'.'}],
  win:{icon:ico,executableName:'Yumi',target:['nsis']},compression:'normal',
  nsis:{oneClick:false,perMachine:false,allowElevation:false,allowToChangeInstallationDirectory:true,createDesktopShortcut:true,createStartMenuShortcut:true,deleteAppDataOnUninstall:false,artifactName:'Yumi-Setup.exe',shortcutName:'Yumi',runAfterFinish:true},
  publish:{provider:'generic',url:'https://github.com/IntelZ9/Yumi/releases/latest/download/'}
 }})
 console.log('BUILT',results)
}
release().catch(e=>{console.error(e);process.exitCode=1})
