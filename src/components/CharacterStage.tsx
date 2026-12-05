import { useRef, useState } from 'react';
import { defaultCharacter, type CharacterAsset } from '../character/assets';
import type { CharacterState } from '../character/states';
import { useCursorParallax } from '../hooks/useCursorParallax';
import { CharacterEyes } from './CharacterEyes';

interface CharacterStageProps {
  readonly state: CharacterState;
  readonly asset?: CharacterAsset;
}

export function CharacterStage({
  state,
  asset = defaultCharacter,
}: CharacterStageProps) {
  const characterRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(asset.kind === 'image');

  useCursorParallax(characterRef);

  return (
    <div
      ref={characterRef}
      className="character"
      data-state={state}
      data-testid="character"
      aria-hidden="true"
    >
      <div className="character__float">
        <div className="character__aura" />
        <div className="character__media">
          {asset.kind === 'video' ? (
            <video
              className="character__video"
              data-ready={ready}
              poster={asset.poster}
              autoPlay
              loop
              muted
              playsInline
              preload="auto"
              disablePictureInPicture
              onCanPlay={() => setReady(true)}
            >
              <source src={asset.loop} type="video/webm" />
              {asset.fallback ? (
                <source src={asset.fallback} type="video/mp4" />
              ) : null}
            </video>
          ) : (
            <img
              className="character__image"
              data-ready={ready}
              src={asset.src}
              alt=""
              draggable={false}
              onLoad={() => setReady(true)}
            />
          )}
          {asset.kind === 'image' && asset.eyes && ready ? <CharacterEyes /> : null}
          <div className="character__ring" />
          <div className="character__scan" />
          <div className="character__flash" />
        </div>
        <div className="character__orbit">
          <span />
          <span />
          <span />
        </div>
      </div>
    </div>
  );
}
