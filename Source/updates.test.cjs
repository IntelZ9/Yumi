const {EventEmitter} = require('node:events')
const assert = require('node:assert/strict')
const {start} = require('./updates.cjs')
async function simulate(mode, busy = false) {
  const updater = new EventEmitter()
  let restart = false, status
  updater.quitAndInstall = (silent, reopen) => { restart = silent && reopen }
  updater.checkForUpdates = async () => {
    if (mode === 'offline') throw Error('offline')
    if (mode === 'current') return updater.emit('update-not-available')
    updater.emit('update-available', {version:'0.3.2'})
    if (mode === 'bad') return {downloadPromise:Promise.reject(Error('bad checksum'))}
    updater.emit('update-downloaded')
  }
  await start({updater,busy:()=>busy,publish:msg=>{status=msg}})
  assert.equal(updater.allowDowngrade, false)
  assert.equal(updater.allowPrerelease, false)
  assert.ok(updater.autoDownload && updater.autoInstallOnAppQuit)
  if (mode === 'update' && !busy) await new Promise(resolve=>setTimeout(resolve,2000))
  assert.equal(restart, mode === 'update' && !busy)
  return status
}
async function run(){
  assert.match(await simulate('offline'), /retry/)
  assert.match(await simulate('bad'), /retry/)
  assert.match(await simulate('current'), /Up to date/)
  assert.match(await simulate('update',true), /Close Yumi/)
  assert.match(await simulate('update'), /Restarting/)
  console.log('PASS offline startup, bad download, current version, busy session, automatic relaunch')
}
run().catch(e=>{console.error(e);process.exitCode=1})
