# Yumi

A Windows x64 desktop companion with VRM animation, voice calls, local English dictation and direct messages over ZeroTier.

[Download Yumi-Setup.exe](https://github.com/IntelZ9/Yumi/releases/latest/download/Yumi-Setup.exe) · [Release history](https://github.com/IntelZ9/Yumi/releases)

## Get started

1. Close Yumi and run the installer. Versions before 0.3.0 require this one-time manual upgrade. The installer is unsigned.
2. Open Settings, enter a name and save. For chat, add an OpenAI-compatible provider URL ending in /v1, a model ID and your own API key.
3. Use Avatar to load a VRM you have permission to use, or keep the included portrait. Ctrl + Shift + Y toggles the window.
4. For direct messaging, select your own ZeroTier address on each PC. Enter the friend's name and their IPv4 address in separate fields on both PCs. Use Peers while both apps are open. Only use this on a trusted network. Yumi accepts messages from configured IPs on TCP 47831 without additional authentication.

## Privacy and updates

Chat history is stored locally. Chat requests include up to 24 preceding messages. Windows protects saved keys through Electron safeStorage. Dictation uses local Whisper. Calls send recognized speech to your chat provider. If you enable Fish Audio, it can receive spoken text including incoming messages. Remove the Fish key to disable cloud fallback.

Installed copies check GitHub Releases on startup and download newer stable builds. Settings shows the version and update status. If you have started interacting with Yumi, the installer waits for you to close the app. Offline startup still works. Development copies do not self-update.

## Build on Windows x64

Use Node.js 24 and PowerShell from the repository root.

```powershell
npm ci --prefix Source
npm ci --prefix Tools
node Source/node_modules/electron/install.js
./Tools/speech.ps1
npm test --prefix Source
npm run release --prefix Source
node Tools/verify.cjs
```

Run `npm start --prefix Source` for development. The build downloads pinned speech assets, verifies their hashes and packages the viewer, updater and voice runtime. Build outputs live in Build/dist. Keep personal profiles, VRMs, recordings and keys outside Git.

## Publishing

Push to main to publish an update. The Windows release workflow takes the major and minor numbers from Source/package.json and uses its run number as the patch. It tests and builds that commit, checks the packaged application and installer digest, uploads all assets to a draft, then publishes it. A failed build leaves the last successful release available. Use Run workflow on main for a new build. Avoid reusing a published tag.
