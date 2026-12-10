# Physical Android performance verification

Use the Vivo V40 Lite with Android 15 for a first physical-device comparison. Repeat on a genuinely low-end handset with its regular Chrome version. Record each phone’s model, OS and Chrome version, memory and refresh mode, battery saver, charge level and whether it was warm or cool. Record the exact Git SHA and HTML SHA-256 for both builds. Keep content snapshots, charging, refresh mode and test conditions consistent across the pair.

## Serve the two builds over USB

Save the baseline and candidate production builds under `.quality/performance/baseline-build` and `.quality/performance/candidate-build`. Run the following commands from the repository root in separate PowerShell tabs.

```powershell
npx --no-install tsx -e "import { startServer } from './scripts/build/static-server.ts'; void startServer('.quality/performance/baseline-build', 4173).then(({ url }) => console.log(url));"
```

```powershell
npx --no-install tsx -e "import { startServer } from './scripts/build/static-server.ts'; void startServer('.quality/performance/candidate-build', 4174).then(({ url }) => console.log(url));"
```

Enable USB debugging in Android Developer options. Use a USB data cable and accept the debugging prompt for your computer. The existing Android SDK and Chrome are sufficient.

```powershell
$adb = 'E:/MOBILEDEV/Android/Sdk/platform-tools/adb.exe'
& $adb devices -l
& $adb reverse tcp:4173 tcp:4173
& $adb reverse tcp:4174 tcp:4174
```

If more than one device is attached, select the handset with `-s SERIAL` on the ADB commands. In Android Chrome, open `http://127.0.0.1:4173/` and `http://127.0.0.1:4174/`. Use the static build’s base path with both server commands and URLs if it was built for a project subpath. Open `chrome://inspect/#devices` in desktop Chrome, select the Android tab and disable screencasting during recordings. [Chrome remote debugging](https://developer.chrome.com/docs/devtools/remote-debugging/)

## Record the same journeys

1. Collect at least three cold and three warm visits per build, alternating builds across trials. Use Network’s **Disable cache** for cold runs and turn it off for the warm runs. Keep USB as the transport and record restricted-network tests as a separately labeled throttled condition. Save the Performance trace and Network HAR for each attempt, including failures and incomplete samples.
2. Record the first visit, then wait over the painting, stir the moonlight and perform deliberate swipes and flings in both directions. Observe whether content tracks the finger even when the decorative layer draws less often.
3. Open and close a project screenshot, filter and reset the contribution archive, and use its in-page navigation. Exercise the window and letter where the viewport exposes that control. Wait below the hero for ambient meteors and constellations. Tap empty sky, launch several footer stars and pause and resume the animation.
4. Switch to a different Chrome tab for at least ten seconds, then return. Inspect the resulting trace for hidden rendering activity and a burst of queued effects on restoration. Repeat with Android’s reduced-motion preference if available.
5. Repeat the interactions for at least ten minutes per build. Use the Memory panel to record allocation samples and capture comparable post-GC heap snapshots after warm-up and at the end. Report the observed heap and DOM trends, any startup freeze, and thermal or power changes. Keep the Memory recording separate from frame-timing runs where possible.
6. Record DevTools frame intervals and dropped-frame markers separately for native scrolling and each visible renderer. Report p50, p95 and p99 intervals, counts above 25 ms and 50 ms, and the sample count. Capture LCP, CLS and the Event Timing latency of the tested interactions. These visits provide lab diagnostics. [Web Vitals guidance](https://web.dev/articles/vitals)

If the Vivo supports selectable refresh modes, repeat the scroll and sky recordings at its standard and highest available modes. Use the low-end phone’s normal settings for the primary result and label any additional throttling. Record setup failures alongside successful traces. A desktop mobile viewport with CPU throttling is a separate lab configuration.

When finished, remove the two USB mappings and stop the local preview servers.

```powershell
& $adb reverse --remove tcp:4173
& $adb reverse --remove tcp:4174
```
