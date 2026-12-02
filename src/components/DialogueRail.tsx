import {
  characterStateMeta,
  type CharacterState,
} from '../character/states';

interface DialogueRailProps {
  readonly state: CharacterState;
}

export function DialogueRail({ state }: DialogueRailProps) {
  const meta = characterStateMeta[state];

  return (
    <section
      className="dialogue"
      aria-live="polite"
      aria-atomic="true"
      data-testid="dialogue"
    >
      <span className="dialogue__speaker" aria-hidden="true">
        Hop
      </span>
      {state === 'speaking' ? (
        <div
          className="dialogue__voice"
          aria-label="Hop is speaking"
          data-testid="dialogue-line"
        >
          {[0, 1, 2, 3, 4, 5, 6].map((bar) => (
            <i key={bar} style={{ animationDelay: `${bar * 90}ms` }} />
          ))}
        </div>
      ) : (
        <p className="dialogue__text" key={state} data-testid="dialogue-line">
          {meta.line}
        </p>
      )}
    </section>
  );
}
