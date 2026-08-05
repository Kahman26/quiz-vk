"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Cue = "tick" | "reveal" | "start";

/**
 * Короткие сигналы на экране ведущего. Сделаны на WebAudio, а не файлами:
 * три коротких тона не стоят загрузки аудио и лишних запросов.
 *
 * Контекст создаётся при первом нажатии ведущего («Начать игру») — браузеры
 * не дают запускать звук без действия пользователя.
 */
export function useTimerSound() {
  const context = useRef<AudioContext | null>(null);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    return () => {
      void context.current?.close();
      context.current = null;
    };
  }, []);

  const play = useCallback(
    (cue: Cue) => {
      if (muted) return;

      context.current ??= new AudioContext();
      const ctx = context.current;
      if (ctx.state === "suspended") void ctx.resume();

      const tones: Record<Cue, { freq: number; ms: number }[]> = {
        tick: [{ freq: 880, ms: 90 }],
        start: [
          { freq: 523, ms: 120 },
          { freq: 784, ms: 180 },
        ],
        reveal: [
          { freq: 659, ms: 140 },
          { freq: 988, ms: 220 },
        ],
      };

      let offset = 0;
      for (const tone of tones[cue]) {
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();

        oscillator.type = "sine";
        oscillator.frequency.value = tone.freq;

        // Плавное затухание вместо резкого обрыва — иначе слышен щелчок
        const startAt = ctx.currentTime + offset;
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(0.15, startAt + 0.01);
        gain.gain.exponentialRampToValueAtTime(
          0.0001,
          startAt + tone.ms / 1000,
        );

        oscillator.connect(gain).connect(ctx.destination);
        oscillator.start(startAt);
        oscillator.stop(startAt + tone.ms / 1000 + 0.02);

        offset += tone.ms / 1000;
      }
    },
    [muted],
  );

  const toggleMute = useCallback(() => setMuted((current) => !current), []);

  return { play, muted, toggleMute };
}
