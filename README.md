# Big Boy

![The basic interface](docs/overview.png)

This is a somewhat silly project that I build for my little boys who are obsessed
with trains and specifically steam engine locomotives. They run around the house
making steam engine noises, calling themselves steam engines. I take them to
preschool in the mornings and they've taken to calling my car the "Big Black Engine",
which is their name for a specific steam engine: the ["Living Legend" Union Pacific
844](https://www.up.com/heritage/steam/844/index.htm). They also really enjoy the "Big Boy" which is an official nickname for the
[Union Pacific 4014](https://www.up.com/heritage/steam/4014/index.htm).

One morning while driving them to school the idea struck me: _what if my car really
was the Big Black Engine?_ Since I always have my iPhone plugged into my car with
CarPlay anyway, I could play any kind of sounds through the car speakers that I
wanted to: specifically steam engine noises, whistles, and bells. I had the thought
almost immediately that I could probably use the [Geolocation Web API](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API) to get my live
location and possibly even my speed, which could be used to automatically adjust the
sounds of the steam engine, making the sounds from my "steam engine" model what was
actually happening in my car.

This project is my attempt at making a reasonably high-quality attempt at this idea
in an attempt to experiment with new APIs I've not used before
(`navigator.geoLocation`), UI composition with [finite state machines](https://xstate.js.org/), [WebAudio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API),
audio editing, etc.

**But mostly my stakeholders are my two train-loving twin boys who now make me drive
them to school every weekday morning with bells and whistles blaring the whole way. 😅**

## Local development

Use Node 22.22.3 and Yarn 1.22.22. If you use nvm, run `nvm use` in the
repository root. Run `corepack enable` to use the project's Yarn version.

1. Run `yarn install --frozen-lockfile`.
2. Run `yarn start` and open [localhost:3000](http://localhost:3000).

## Checks

GitHub Actions runs these checks on every pull request and every push to `main`.

- `yarn test` runs Vitest once. Use `yarn test:watch` during development.
- `yarn lint` checks the app and tests with ESLint.
- `yarn build` runs `yarn typecheck` and builds the site in `dist/`. Run
  `yarn preview` to serve that build locally.

The tests simulate GPS updates and audio playback. Check the actual sound on a
phone before shipping audio changes.
