<p align="center"><img src=".claude-plugin/icon.png" width="220" alt="night-code: Clawd in a winter hat under the aurora"></p>

# night-code

A winter night for the Claude desktop app.

![The night sky backdrop: code rows, the Milky Way and snowy peaks](docs/sky.png)

*The still backdrop. In the app the aurora, falling snow, shooting stars and the comet move over it on the GPU.*

**The sky**
- Rows of code step upward in three layers of depth. Once Claude runs shell commands, the code is those commands, credentials masked and reduced to plain characters, kept only on your machine.
- A living aurora: curtains whose lower edge ripples like a ribbon, rays sliding sideways, bright patches drifting along it. Its light falls faintly on the snow below.
- The Milky Way, shooting stars every few seconds, and now and then a comet with a blue ion tail and a curved dust tail.
- Three ranges of snowy peaks with shaded faces, ragged snow lines and valley mist.
- Snow falling at three depths, with a few large out-of-focus flakes drifting close.

**Interaction**
- Click anywhere and two rings spread out like water.
- The rim of the message box lights up as the pointer comes near.
- While Claude works, two lights chase each other around the message box in aurora colours.

**Clawd** (our own pixel art, in the spirit of Claude's mascot), in a winter hat on the message box:

![Clawd's poses: standing, waving, picked up, parachute, jets home, typing, dizzy, dancing](docs/clawd-poses.png)

- Drag it, fling it: it flies, bounces off the walls, lands in a puff of dust, and gets dizzy after a hard knock.
- Drop it from high up and it opens a parachute; leave it far away and it flies home on two jets.
- It waves, wanders, dances now and then, and types on a laptop while Claude works. Every move has a small synthesized sound (see `sounds/make-sounds.mjs`).

**Overview pane**: sessions, messages, total tokens, active days, cache hit rate and favorite model, with **Models** and **Quotas** tabs. Open it with `/overview`. Usage is counted from the moment the plugin is installed.

**Sound**: wind over snow and soft bell cues, once you turn the theme's sound on from the speaker in the session's title bar.

The effects run on the GPU at 60 frames a second and want a dedicated graphics card; on a weak one the still scene shows instead. Turning the plugin off brings the app's own look back.

## Install

At the prompt of a terminal session:

```
/plugin install night-code --marketplace sum0126266422-gif/night-theme-claude
```

Answer `y` to add the marketplace, then pick a scope.

From a shell:

```
claude plugin install night-code --marketplace sum0126266422-gif/night-theme-claude
```

Turn it off or on again from the app's plugin list.

## License

MIT
