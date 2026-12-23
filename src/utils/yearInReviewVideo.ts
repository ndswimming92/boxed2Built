/**
 * Turns a drawing function into an MP4, in the browser. Every frame is drawn and
 * encoded in turn rather than recorded off the screen, so the result never
 * stutters and usually takes less time than the video lasts. Nothing is uploaded.
 */

/** Portrait 9:16, the shape of a phone held upright. */
export const VIDEO_WIDTH = 1080;
export const VIDEO_HEIGHT = 1920;
const FPS = 30;
const BITRATE = 4_000_000;

export interface VideoRequest {
  seconds: number;
  /** Draws the whole picture as it looks at `time`, in seconds. */
  drawFrame: (ctx: CanvasRenderingContext2D, time: number) => void;
  canvas: HTMLCanvasElement;
  /** 0 to 1. */
  onProgress: (share: number) => void;
  signal: AbortSignal;
}

export interface MadeVideo {
  blob: Blob;
  /** H.264 plays everywhere. The fallback codecs may not open on an older iPhone. */
  playsEverywhere: boolean;
}

/** Lets the page repaint. Unlike a timer, this is not slowed down in a background tab. */
const breathe = () =>
  new Promise<void>(resolve => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });

export async function makeVideo({ seconds, drawFrame, canvas, onProgress, signal }: VideoRequest): Promise<MadeVideo> {
  // Only fetched when someone asks for a video.
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output, getFirstEncodableVideoCodec } = await import('mediabunny');

  const codec =
    typeof VideoEncoder === 'undefined'
      ? null
      : await getFirstEncodableVideoCodec(['avc', 'vp9', 'av1'], { width: VIDEO_WIDTH, height: VIDEO_HEIGHT, bitrate: BITRATE });
  if (!codec) throw new Error('This browser cannot make videos. Try an up-to-date Chrome, Edge or Safari.');

  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('This browser cannot draw the video.');

  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const source = new CanvasSource(canvas, { codec, bitrate: BITRATE });
  output.addVideoTrack(source, { frameRate: FPS });

  try {
    await output.start();
    const frames = Math.round(seconds * FPS);
    for (let frame = 0; frame < frames; frame += 1) {
      signal.throwIfAborted();
      drawFrame(ctx, frame / FPS);
      // Waits whenever the encoder falls behind, so memory stays flat.
      await source.add(frame / FPS, 1 / FPS);
      if (frame % 5 === 0) {
        onProgress(frame / frames);
        await breathe();
      }
    }
    await output.finalize();
  } catch (err) {
    if (output.state !== 'finalized' && output.state !== 'canceled') await output.cancel().catch(() => {});
    throw err;
  }
  signal.throwIfAborted();
  onProgress(1);
  return { blob: new Blob([target.buffer!], { type: 'video/mp4' }), playsEverywhere: codec === 'avc' };
}
