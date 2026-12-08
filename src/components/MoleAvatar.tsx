interface MoleAvatarProps {
  uri: string;
  size?: number;
  alt?: string;
}

/** The active mole face, drawn as a round sticker. */
export function MoleAvatar({ uri, size, alt = 'Current mole' }: MoleAvatarProps) {
  return (
    <div className="mole-preview" style={size ? { width: size, height: size } : undefined}>
      <img src={uri} alt={alt} draggable={false} />
    </div>
  );
}
