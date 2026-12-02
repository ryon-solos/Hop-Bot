import {
  characterStateMeta,
  characterStates,
  type CharacterState,
} from '../character/states';
import {
  emojiAssetUrl,
  reactionEmoji,
  type ReactionKey,
} from '../character/reactions';

interface DebugPanelProps {
  readonly state: CharacterState;
  readonly onState: (state: CharacterState) => void;
  readonly onReact: (key: ReactionKey) => void;
  readonly onClose: () => void;
}

export function DebugPanel({
  state,
  onState,
  onReact,
  onClose,
}: DebugPanelProps) {
  return (
    <aside className="debug" aria-label="Development controls" data-testid="debug-panel">
      <header className="debug__header">
        <span>Character lab</span>
        <button type="button" className="debug__close" onClick={onClose} aria-label="Close development controls">
          ×
        </button>
      </header>

      <div className="debug__grid">
        {characterStates.map((value) => (
          <button
            key={value}
            type="button"
            className="debug__button"
            data-active={value === state}
            onClick={() => onState(value)}
            data-testid={`state-${value}`}
            title={characterStateMeta[value].line}
          >
            {value}
          </button>
        ))}
      </div>

      <div className="debug__label">Emoji signal</div>
      <div className="debug__emojis">
        {reactionEmoji.map((reaction) => (
          <button
            key={reaction.key}
            type="button"
            className="debug__emoji"
            onClick={() => onReact(reaction.key)}
            aria-label={`Send ${reaction.label} reaction`}
            data-testid={`react-${reaction.key}`}
          >
            <img src={emojiAssetUrl(reaction.file)} alt="" />
          </button>
        ))}
      </div>

      <p className="debug__hint">Ctrl+Shift+D to hide</p>
    </aside>
  );
}
