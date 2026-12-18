# FastStrap PC 1.0.0

Windows version of FastStrap. It writes Roblox's `ClientAppSettings.json`, tunes Windows while Roblox runs, and launches Roblox.

## Get the .exe without a PC
1. Make a GitHub repo and upload everything in this folder (keep the `.github` folder).
2. Open the repo's **Actions** tab, run **Build FastStrap PC** (it also runs on every push).
3. When it finishes, download the **FastStrap-PC** artifact. Inside is `FastStrap-PC-1.0.0-portable.exe`. No install needed.

## Build on a PC
```
npm install
npm test
npm run dist      # portable .exe in dist/
npm start         # run without building
```

## What carried over from the Android app
Tweaks (toggles and dropdowns), custom FPS target, flag editor with notes, packs (edit, duplicate, conflicts), flag library with Test,
flag history with diffs, undo last apply, check flags match, preview, safe mode, profiles with share codes, 13 games with flag packs and
launch links, custom font and death sound, themes, dark mode, 15 languages, Discord and TikTok buttons, settings backup, diagnostic report.

## What changed for PC
| Android | PC |
|---|---|
| Shizuku / root | Not needed. Flags are a file in Roblox's version folder |
| Stretched screen (removed on Android) | Changes the screen resolution while Roblox runs and restores it after |
| Game Mode, battery, Wi-Fi, SetEdit, refresh rate | High process priority, High performance power plan, GPU preference, fullscreen optimizations, kill list, cache clear |
| Floating button, FPS meter, A/B test | Not ported (use Roblox's own FPS counter tweak) |
| Custom sky | Not ported (Roblox's sky files are in a format FastStrap can't safely replace) |
| Vulkan / OpenGL | Rendering mode: Direct3D 11, Vulkan, OpenGL |

## Notes
- Roblox on Windows only honors an allowlist of flags. Tweaks marked as not allowlisted may be ignored. Settings > "Hide tweaks not on the allowlist" hides them.
- Other launchers (Bloxstrap and similar) rewrite the same file. Launch from FastStrap.
- A Roblox update makes a new version folder. Apply and launch writes your flags and mods into it.
- If the screen ever stays at the wrong size, System tools > Restore screen now.
- The Windows-only parts (display change, power plan, registry) were written without a Windows PC to test on. The flag, mod, session and UI logic is covered by `npm test`.
