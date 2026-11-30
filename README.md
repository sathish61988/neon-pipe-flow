# Neon Pipe Flow

![Neon Pipe Flow](preview.png)

A 30-level cyber-industrial pipe puzzle game built with HTML5 Canvas and WebAudio. Rotate dark-metallic neon conduits inside a futuristic water-storage factory to seal the circuit and route pressurized energy from the **IN** reactor core to the **OUT** target before the countdown expires.

## Features

- **30 Progressive Levels:** Scales from `4×4` access grids up to `7×7` overdrive matrices with laser-locked blocker tiles and 3-star move targets.
- **Cyber-Industrial Visuals:** Glowing cyan/emerald plasma flow pulses, spark particles, tactile tile feedback, and a local water-storage factory backdrop (`assets/factory-bg.png`).
- **Synthesized WebAudio SFX:** Mechanical rotation clicks, harmonic node-connection chimes, hint sweeps, and victory surges with a mute toggle.
- **Level Select & Progress Saving:** Track unlocked sectors and star ratings locally via `localStorage`.

## Controls

- **Tap / Click a Pipe:** Rotate the conduit 90 degrees clockwise.
- **Restart:** Reset the current level grid and timer.
- **Get Hint:** Highlight and lock one solution-path conduit into its correct orientation.
- **+30s Extra Time:** Extend the reactor countdown if time runs out.

## Run Locally

Serve the repository root with any static HTTP server (ES modules require HTTP rather than `file://`), for example:

```sh
npx serve .
```
