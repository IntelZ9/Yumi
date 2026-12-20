'use strict'

// The builder bundles electron-updater here, leaving Electron's APIs external.
function client() {
  return require('electron-updater').autoUpdater
}

async function start({updater = client(), busy, publish}) {
  updater.allowPrerelease = false
  updater.allowDowngrade = false
  updater.autoDownload = true
  updater.autoInstallOnAppQuit = true
  updater.disableDifferentialDownload = true
  updater.logger = null
  let ready = false
  const failed = () => {
    if (!ready) publish('Update check failed. Yumi will retry next launch.')
  }
  updater.on('error', failed)
  updater.on('update-not-available', () => publish('Up to date'))
  updater.on('update-available', info => publish('Downloading v' + info.version))
  updater.on('download-progress', event => publish('Downloading update ' + Math.floor(event.percent) + '%'))
  updater.once('update-downloaded', () => {
    ready = true
    if (busy()) return publish('Update ready. Close Yumi to install.')
    publish('Restarting to install update…')
    setTimeout(() => {
      if (busy()) return publish('Update ready. Close Yumi to install.')
      updater.quitAndInstall(true, true)
    }, 1800)
  })
  publish('Checking for updates…')
  try {
    const result = await updater.checkForUpdates()
    if (result?.downloadPromise) await result.downloadPromise
  } catch { failed() }
}
module.exports = {start, client}
