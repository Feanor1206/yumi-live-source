import Image from 'next/image';

export function VoiceScene({ scene, activity = 'idle', ringing = false }: {
  scene: 'call' | 'shadowing';
  activity?: 'idle' | 'listening' | 'recording';
  ringing?: boolean;
}) {
  const path = '/images/voice-scenes/' + scene;

  return <div className="voice-scene" data-voice-scene={scene} data-activity={activity}
    data-ringing={ringing} aria-hidden="true">
    <div className="voice-scene-canvas">
      <Image src={path + '-background.webp'} alt="" data-layer="background" fill
        sizes="(max-width: 520px) 100vw, 400px" loading="eager" unoptimized />
      <Image src={path + '-yumi.webp'} alt="" data-layer="yumi" width={512} height={468} loading="eager" unoptimized />
      <Image src={path + '-prop.webp'} alt="" data-layer="prop" width={scene === 'call' ? 384 : 352}
        height={scene === 'call' ? 256 : 322} loading="eager" unoptimized />
    </div>
  </div>;
}
