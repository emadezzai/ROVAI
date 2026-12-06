import React, { useRef, useEffect } from 'react';

export interface WaveformVisualizerProps {
  stream?: MediaStream | null;
  isActive?: boolean;
  color?: string;
  width?: number;
  height?: number;
}

export const WaveformVisualizer: React.FC<WaveformVisualizerProps> = ({
  stream,
  isActive = false,
  color = '#FF4F01',
  width = 120,
  height = 28,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animFrameRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!isActive) {
      // Clear or draw resting flat line
      ctx.clearRect(0, 0, width, height);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();
      return;
    }

    let audioCtx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let source: MediaStreamAudioSourceNode | null = null;

    if (stream) {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtx = new AudioCtx();
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source = audioCtx.createMediaStreamSource(stream);
        source.connect(analyser);
      } catch {
        // Fallback simulation below
      }
    }

    const render = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';

      if (analyser) {
        const data = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(data);
        const barCount = 12;
        const barWidth = width / barCount - 2;

        for (let i = 0; i < barCount; i++) {
          const val = data[i] || 0;
          const barHeight = Math.max(3, (val / 255) * height * 0.9);
          const x = i * (barWidth + 2);
          const y = (height - barHeight) / 2;
          ctx.fillStyle = color;
          ctx.fillRect(x, y, barWidth, barHeight);
        }
      } else {
        // Animated pulse wave simulation
        const time = Date.now() * 0.005;
        const barCount = 12;
        const barWidth = width / barCount - 2;

        for (let i = 0; i < barCount; i++) {
          const amp = Math.sin(time + i * 0.5) * 0.5 + 0.5;
          const barHeight = Math.max(3, amp * (height - 6));
          const x = i * (barWidth + 2);
          const y = (height - barHeight) / 2;
          ctx.fillStyle = color;
          ctx.fillRect(x, y, barWidth, barHeight);
        }
      }

      animFrameRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
      source?.disconnect();
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
    };
  }, [isActive, stream, color, width, height]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className="waveform-canvas"
      style={{ display: 'inline-block', verticalAlign: 'middle' }}
    />
  );
};
