# Big Boy

![Classic Cab with the locomotive running](docs/overview.png)

This is a somewhat silly project that I build for my little boys who are obsessed with trains and specifically steam engine locomotives. They run around the house making steam engine noises, calling themselves steam engines. I take them to preschool in the mornings and they've taken to calling my car the "Big Black Engine", which is their name for a specific steam engine: the ["Living Legend" Union Pacific 844](https://www.up.com/heritage/steam/844/index.htm). They also really enjoy the "Big Boy" which is an official nickname for the [Union Pacific 4014](https://www.up.com/heritage/steam/4014/index.htm).

One morning while driving them to school the idea struck me: _what if my car really was the Big Black Engine?_ Since I always have my iPhone plugged into my car with CarPlay anyway, I could play any kind of sounds through the car speakers that I wanted to: specifically steam engine noises, whistles, and bells. I had the thought almost immediately that I could probably use the [Geolocation Web API](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API) to get my live location and possibly even my speed, which could be used to automatically adjust the sounds of the steam engine, making the sounds from my "steam engine" model what was actually happening in my car.

This project is my attempt at making a reasonably high-quality attempt at this idea in an attempt to experiment with new APIs I've not used before (`navigator.geolocation`), UI composition with [finite state machines](https://xstate.js.org/), [WebAudio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API), audio editing, etc.

**But mostly my stakeholders are my two train-loving twin boys who now make me drive them to school every weekday morning with bells and whistles blaring the whole way. 😅**

## Playing the locomotive

### Getting rolling

The engine starts with the **Throttle** in **Brake**. If the cab is silent, tap the screen to enable sound. If the engine sound fails to load, tap again to retry.

Slide the red **Throttle** up through eight notches. Speed builds gradually, reaching 60 mph at **Notch 8**. Pull back to **Coast** to roll without exhaust, or all the way down to **Brake** to stop.

Tap the track to jump to a notch, or drag the handle. The lever follows your finger even if it drifts sideways. With the throttle focused, use the arrow keys, Home, or End.

### Watching the train

Big Boy's 68-inch driving wheels, connecting rods, and passing scenery move with your speed. Watch the smoke trail farther behind the stack as you pick up speed.

In landscape mode, tap the expand icon to fill the cab with the train. Swipe sideways to see the tender. Tap the restore icon or press Escape to return to the controls without interrupting the engine. The animation respects reduced-motion settings.

### Whistle and bell

Hold **Whistle** and pull down for more steam or push up for less. Listen for the change in tone and watch the pressure gauge dip as a white plume rises. Release the whistle and watch the last clouds drift away. With a keyboard, hold Space or Enter and adjust the valve with the arrow keys. Tap **Bell** to start ringing and tap again to let the last ring fade out.

### Riding along with GPS

Tap **GPS** beside **Bell** to follow the car's speed. While the button is lit, the lever controls **Engine load** and the car sets the pace. Tap **GPS** again to return to manual control and coast from the last speed, capped at 60 mph.

If location access is denied or tracking fails, the cab returns to manual control. If GPS is connected but has no speed reading, the engine idles.

### Blowing the boiler

In manual mode, push the throttle to **Notch 8** and wait for **60 mph**. When the cab dares you to **Hold whistle!**, hold it for five uninterrupted seconds. The warning beeps get faster over the last three seconds, then the whole cab goes up in a loud blast. Tap **Fix the train!** to play again.

Changed your mind? Release the whistle, ease off the throttle, or switch to GPS to cancel the countdown. The boiler can't blow in GPS mode, even at highway speed.

### Dynamic sound

Manual and GPS modes share the same Web Audio engine. At rest you hear the oil fire and the turbine spinning up. Starting while moving skips straight to the running turbine. The engine idles below 1 mph. The sound tops out at 60 mph while the digital readout continues to show the actual GPS speed.

Four recorded exhaust strokes, each available in six lengths, play in tight pairs at their original pitch. The rhythm follows the driving wheels. Above 30 mph the tails shorten, and above 45 mph the bass eases off so you can still hear the rolling rumble and rod knocks. Rail joints clank according to distance traveled.

The whistle loads on first use. Release it during loading to cancel the sound. If loading fails, pull the whistle again to retry.

## Local development

Use Node 22.22.3 and Yarn 1.22.22. If you use nvm, run `nvm use` in the repository root. Run `corepack enable` to use the project's Yarn version.

1. Run `yarn install --frozen-lockfile`.
2. Run `yarn start` and open [localhost:3000](http://localhost:3000).

## Checks

GitHub Actions runs these checks on every pull request and every push to `main`.

- `yarn test` runs Vitest once. Use `yarn test:watch` during development.
- `yarn lint` runs Ultracite to check lint rules with Oxlint and formatting with Oxfmt. Run `yarn fix` to apply automatic fixes.
- `yarn build` runs `yarn typecheck` and builds the site in `dist/`. Run `yarn preview` to serve that build locally.

The tests simulate GPS updates and audio playback. Check the actual sound on a phone before shipping audio changes.
