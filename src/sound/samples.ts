export type EngineSamples = Awaited<ReturnType<typeof loadEngine>>;

export async function loadEngine(load: (name: string) => Promise<AudioBuffer>) {
  const chuffNames = [1, 2, 3, 4].flatMap((i) =>
    [150, 180, 205, 230, 300, 0].map(
      (ms) => `Chuff${i}M${ms ? '_' + ms + 'ms' : ''}`
    )
  );
  const [oil, startup, runningLoop, jointSamples, chuffs] = await Promise.all([
    load('OilFireLoop'),
    load('Startup'),
    load('RunningLoop'),
    Promise.all(
      Array.from({ length: 8 }, (_, i) => load('RailJoint' + (i + 1)))
    ),
    Promise.all(chuffNames.map(load)),
  ]);
  return { oil, startup, runningLoop, jointSamples, chuffs };
}
