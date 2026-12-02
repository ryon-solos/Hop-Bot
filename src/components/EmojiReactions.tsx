import type { CSSProperties } from 'react';
import { emojiAssetUrl } from '../character/reactions';
import type { ReactionInstance } from '../hooks/useReactions';

interface EmojiReactionsProps {
  readonly reactions: readonly ReactionInstance[];
}

type ReactionStyle = CSSProperties & {
  '--reaction-size': string;
  '--reaction-rotate': string;
  '--reaction-drift': string;
  '--reaction-duration': string;
  '--reaction-delay': string;
};

export function EmojiReactions({ reactions }: EmojiReactionsProps) {
  return (
    <div className="reactions" aria-hidden="true" data-testid="reactions">
      {reactions.map((reaction) => {
        const style: ReactionStyle = {
          left: `${reaction.x}%`,
          top: `${reaction.y}%`,
          '--reaction-size': `${reaction.size}px`,
          '--reaction-rotate': `${reaction.rotate}deg`,
          '--reaction-drift': `${reaction.drift}px`,
          '--reaction-duration': `${reaction.duration}ms`,
          '--reaction-delay': `${reaction.delay}ms`,
        };

        return (
          <span
            key={reaction.id}
            className="reaction"
            style={style}
            data-reaction={reaction.key}
          >
            <img
              src={emojiAssetUrl(reaction.file)}
              alt=""
              draggable={false}
            />
          </span>
        );
      })}
    </div>
  );
}
