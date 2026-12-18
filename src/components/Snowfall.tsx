type Flake = {
  id: number;
  left: number;
  size: number;
  duration: number;
  delay: number;
  drift: number;
  opacity: number;
  blur: number;
};

function makeFlakes(count: number, seed = 20261218, near = false): Flake[] {
  let state = seed;
  const next = () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
  return Array.from({ length: count }, (_, id) => {
    const size = near ? 9 + next() * 8 : 2.5 + next() * 6.5;
    const close = near || size > 6.2;
    return {
      id,
      left: next() * 100,
      size,
      duration: near ? 18 + next() * 14 : 10 + next() * 14 + (close ? -4 : 0),
      delay: -(next() * 26),
      drift: (next() - 0.5) * (near ? 240 : 150),
      opacity: near ? 0.22 + next() * 0.26 : close ? 0.45 + next() * 0.35 : 0.25 + next() * 0.4,
      blur: near ? 0.8 : close ? 1.4 : 0,
    };
  });
}

const FLAKES = makeFlakes(38);
const NEAR_FLAKES = makeFlakes(11, 99176231, true);

function flakeStyle(flake: Flake) {
  return {
    "--x": `${flake.left.toFixed(2)}%`,
    "--size": `${flake.size.toFixed(1)}px`,
    "--dur": `${flake.duration.toFixed(1)}s`,
    "--delay": `${flake.delay.toFixed(1)}s`,
    "--drift": `${flake.drift.toFixed(0)}px`,
    "--o": flake.opacity.toFixed(2),
    "--blur": `${flake.blur}px`,
  } as React.CSSProperties;
}

export function Snowfall() {
  return (
    <>
      <div className="snowfall" aria-hidden="true">
        {FLAKES.map((flake) => (
          <span key={flake.id} className="snowflake" style={flakeStyle(flake)} />
        ))}
      </div>
      <div className="snowfall snowfall-near" aria-hidden="true">
        {NEAR_FLAKES.map((flake) => (
          <span key={flake.id} className="snowflake" style={flakeStyle(flake)} />
        ))}
      </div>
    </>
  );
}
