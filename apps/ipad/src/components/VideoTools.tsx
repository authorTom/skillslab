import { useEffect, useId, useRef, useState } from "react";
import {
  chapterAt,
  clearLoop,
  formatTimestamp,
  loopJump,
  NO_LOOP,
  PLAYBACK_RATES,
  REPLAY_SECONDS,
  setLoopEnd,
  setLoopStart,
  type Chapter,
  type LoopRange,
} from "@/data/videoTools";
import { Eyebrow } from "./PageTitle";
import { CloseIcon, PauseIcon, PlayIcon, RepeatIcon } from "./icons";

/**
 * One control system for an uploaded video: the inline player has no native
 * controls (iOS's full-screen player still shows its own), so everything
 * here mirrors the video's own events rather than keeping separate state.
 */
export interface VideoPlayer {
  time: number;
  duration: number;
  playing: boolean;
  rate: number;
  loop: LoopRange;
  /** Index of the chapter playing, or -1 before the first. */
  current: number;
  togglePlay: () => void;
  seek: (to: number, play?: boolean) => void;
  skip: (seconds: number) => void;
  changeRate: (rate: number) => void;
  markStart: () => void;
  markEnd: () => void;
  clear: () => void;
}

export function useVideoPlayer(
  video: React.RefObject<HTMLVideoElement | null>,
  chapters: Chapter[],
  /** The source playing; listeners are reattached when it changes. */
  src: string | null
): VideoPlayer {
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [loop, setLoop] = useState<LoopRange>(NO_LOOP);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const onTime = () => setTime(v.currentTime);
    const onDuration = () => setDuration(Number.isFinite(v.duration) ? v.duration : 0);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    // iOS's full-screen player has its own speed menu.
    const onRate = () => setRate(v.playbackRate);
    const events: [string, () => void][] = [
      ["timeupdate", onTime],
      ["seeked", onTime],
      ["loadedmetadata", onDuration],
      ["durationchange", onDuration],
      ["play", onPlay],
      ["pause", onPause],
      ["ended", onPause],
      ["ratechange", onRate],
    ];
    for (const [name, fn] of events) v.addEventListener(name, fn);
    onDuration();
    setPlaying(!v.paused && !v.ended);
    return () => {
      for (const [name, fn] of events) v.removeEventListener(name, fn);
    };
  }, [video, src]);

  // timeupdate fires only a few times a second, too coarse to end a loop
  // cleanly, so check every frame while a loop is set.
  useEffect(() => {
    const v = video.current;
    if (!v || loop.end === null) return;
    let frame = 0;
    const tick = () => {
      const jump = loopJump(loop, v.currentTime);
      if (jump !== null) v.currentTime = jump;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [video, loop]);

  function seek(to: number, play = false) {
    const v = video.current;
    if (!v) return;
    v.currentTime = to;
    setTime(to);
    if (play) void v.play().catch(() => {});
  }

  return {
    time,
    duration,
    playing,
    rate,
    loop,
    current: chapterAt(chapters, time),
    togglePlay() {
      const v = video.current;
      if (!v) return;
      if (v.paused || v.ended) void v.play().catch(() => {});
      else v.pause();
    },
    seek,
    skip(seconds) {
      const v = video.current;
      if (!v) return;
      const end = Number.isFinite(v.duration) ? v.duration : Infinity;
      seek(Math.min(end, Math.max(0, v.currentTime + seconds)));
    },
    changeRate(next) {
      const v = video.current;
      if (!v) return;
      v.playbackRate = next;
      v.defaultPlaybackRate = next;
      setRate(next);
    },
    markStart() {
      const v = video.current;
      if (v) setLoop(setLoopStart(loop, v.currentTime));
    },
    markEnd() {
      const v = video.current;
      if (!v) return;
      const next = setLoopEnd(loop, v.currentTime);
      if (next === loop) return;
      setLoop(next);
      // Start repeating straight away.
      if (next.start !== null) seek(next.start, true);
    },
    clear() {
      setLoop(clearLoop());
    },
  };
}

/** The current chapter, floating over the top-left of the video. */
export function ChapterChip({ chapters, player }: { chapters: Chapter[]; player: VideoPlayer }) {
  const chapter = chapters[player.current];
  if (!chapter) return null;
  return (
    <span
      aria-hidden="true"
      className="glass pointer-events-none absolute left-4 top-4 max-w-[calc(100%-6rem)] truncate rounded-full px-3.5 py-1.5 text-[0.9375rem] font-medium"
    >
      Chapter {player.current + 1} · {chapter.title}
    </span>
  );
}

/** The scrubber, with chapter ticks and the loop drawn on it, and play,
 *  ±5 s and speed below. */
export function Transport({
  player,
  chapters,
  ready,
}: {
  player: VideoPlayer;
  chapters: Chapter[];
  /** False until the video's metadata has loaded; seeking fails before that. */
  ready: boolean;
}) {
  const { time, duration, loop } = player;
  const at = (t: number) => `${duration > 0 ? Math.min(100, Math.max(0, (t / duration) * 100)) : 0}%`;
  const chapter = chapters[player.current];
  const valueText = `${formatTimestamp(time)} of ${formatTimestamp(duration)}${chapter ? `, ${chapter.title}` : ""}`;
  const tap = useRef<{ x: number; y: number } | null>(null);

  return (
    <div className="mt-4">
      <div className="relative h-11">
        {/* Inset by half the thumb, so percentages line up with its centre. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-3 top-1/2 -translate-y-1/2">
          <div className="relative h-5">
            <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 overflow-hidden rounded-full bg-surface-3">
              <div className="h-full rounded-full bg-accent" style={{ width: at(time) }} />
            </div>
            {loop.start !== null && loop.end !== null && (
              <div
                className="absolute inset-y-0 rounded-md bg-accent/18 ring-2 ring-inset ring-accent"
                style={{ left: at(loop.start), width: `calc(${at(loop.end)} - ${at(loop.start)})` }}
              />
            )}
            {loop.start !== null && loop.end === null && (
              <div className="absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-accent" style={{ left: at(loop.start) }} />
            )}
            {duration > 0 &&
              chapters.map((c, i) => (
                <div
                  key={`${c.time}-${i}`}
                  className="absolute top-1/2 h-[18px] w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink"
                  style={{ left: at(c.time) }}
                />
              ))}
          </div>
        </div>
        <input
          type="range"
          aria-label="Seek"
          aria-valuetext={valueText}
          min={0}
          max={duration || 0}
          step={1}
          value={Math.min(time, duration || 0)}
          disabled={!ready || duration === 0}
          onChange={(e) => player.seek(Number(e.target.value))}
          // WebKit on iOS moves only by dragging the thumb, so a tap on the
          // track seeks there too.
          onPointerDown={(e) => {
            tap.current = e.pointerType === "mouse" ? null : { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={(e) => {
            const start = tap.current;
            tap.current = null;
            if (!start || duration === 0) return;
            if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) return;
            const r = e.currentTarget.getBoundingClientRect();
            const f = (e.clientX - r.left - 12) / (r.width - 24);
            player.seek(Math.min(1, Math.max(0, f)) * duration);
          }}
          className="relative h-11 w-full cursor-pointer appearance-none bg-transparent disabled:cursor-default disabled:opacity-45 [&::-webkit-slider-runnable-track]:h-11 [&::-webkit-slider-runnable-track]:bg-transparent [&::-webkit-slider-thumb]:mt-2.5 [&::-webkit-slider-thumb]:h-6 [&::-webkit-slider-thumb]:w-6 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-[0_0_0_3px_var(--accent),0_2px_6px_rgb(0_0_0/0.25)] [&::-moz-range-thumb]:h-6 [&::-moz-range-thumb]:w-6 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-[3px] [&::-moz-range-thumb]:border-accent [&::-moz-range-thumb]:bg-white"
        />
      </div>
      <div aria-hidden="true" className="flex justify-between px-1 font-mono text-[0.9375rem] tabular-nums text-ink-2">
        <span>{formatTimestamp(time)}</span>
        <span>{formatTimestamp(duration)}</span>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="flex items-center gap-3">
          <SkipButton label={`Back ${REPLAY_SECONDS} seconds`} disabled={!ready} onClick={() => player.skip(-REPLAY_SECONDS)}>
            −{REPLAY_SECONDS}
          </SkipButton>
          <button
            type="button"
            onClick={player.togglePlay}
            aria-label={player.playing ? "Pause" : "Play"}
            className="flex h-15 w-15 items-center justify-center rounded-full bg-accent text-on-accent shadow-sm transition duration-150 hover:bg-accent-hover active:scale-95"
          >
            {player.playing ? <PauseIcon className="h-7 w-7" /> : <PlayIcon className="ml-1 h-7 w-7" />}
          </button>
          <SkipButton label={`Forward ${REPLAY_SECONDS} seconds`} disabled={!ready} onClick={() => player.skip(REPLAY_SECONDS)}>
            +{REPLAY_SECONDS}
          </SkipButton>
        </div>

        <div
          role="group"
          aria-label="Playback speed"
          className="flex rounded-full bg-surface p-1 shadow-card ring-1 ring-line"
        >
          {PLAYBACK_RATES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={player.rate === r}
              aria-label={`${r} times speed`}
              disabled={!ready}
              onClick={() => player.changeRate(r)}
              className={`min-h-11 min-w-14 rounded-full px-3 font-mono text-[0.875rem] tabular-nums transition duration-150 active:scale-[0.96] disabled:opacity-45 ${
                player.rate === r ? "bg-ink text-canvas" : "text-ink-2 hover:bg-surface-2"
              }`}
            >
              {r}×
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function SkipButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-13 w-13 items-center justify-center rounded-full bg-surface text-[1rem] font-semibold tabular-nums text-ink shadow-card ring-1 ring-inset ring-line-strong transition duration-150 hover:bg-surface-2 active:scale-95 disabled:opacity-45"
    >
      {children}
    </button>
  );
}

/** An A–B loop, for repeating one movement. */
export function LoopControls({ player, ready }: { player: VideoPlayer; ready: boolean }) {
  const headingId = useId();
  const { loop } = player;
  const looping = loop.start !== null && loop.end !== null;

  return (
    <section
      role="group"
      aria-labelledby={headingId}
      className="mt-6 rounded-[1.25rem] bg-surface p-4 shadow-card ring-1 ring-line"
    >
      <h2 id={headingId} className="flex items-center gap-2 text-[1rem] font-semibold text-ink">
        <RepeatIcon className="h-5 w-5 text-ink-2" />
        Loop a section
      </h2>
      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        <LoopButton disabled={!ready} onClick={player.markStart} active={loop.start !== null}>
          Set start
        </LoopButton>
        <LoopButton disabled={!ready || loop.start === null} onClick={player.markEnd} active={looping}>
          Set end
        </LoopButton>
        {loop.start !== null && (
          <button
            type="button"
            aria-label="Clear loop"
            onClick={player.clear}
            className="flex h-13 w-13 items-center justify-center rounded-full bg-surface text-ink ring-1 ring-inset ring-line-strong transition duration-150 hover:bg-surface-2 active:scale-95"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        )}
      </div>
      <p aria-live="polite" className={`mt-3 text-[0.9375rem] ${looping ? "font-medium text-accent-ink" : "text-ink-2"}`}>
        {loop.start === null
          ? "Not looping. Set a start and end to repeat one movement."
          : loop.end === null
            ? `Start set at ${formatTimestamp(loop.start)}. Now set the end.`
            : `Looping ${formatTimestamp(loop.start)}–${formatTimestamp(loop.end)}`}
      </p>
    </section>
  );
}

function LoopButton({
  active,
  disabled,
  onClick,
  children,
}: {
  active: boolean;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex min-h-13 items-center rounded-full px-5 text-[1rem] font-medium ring-1 ring-inset transition duration-150 active:scale-[0.97] disabled:opacity-45 ${
        active ? "bg-accent-soft text-accent-ink ring-accent/40" : "bg-surface text-ink ring-line-strong hover:bg-surface-2"
      }`}
    >
      {children}
    </button>
  );
}

/** The video's chapters; the one playing uses the shared selected-row style
 *  and says so in words, not only colour. */
export function ChapterList({ chapters, player, ready }: { chapters: Chapter[]; player: VideoPlayer; ready: boolean }) {
  if (chapters.length === 0) return null;
  return (
    <div className="mt-6">
      <Eyebrow tone="muted">Chapters</Eyebrow>
      <ol aria-label="Chapters" className="mt-3 space-y-1 rounded-[1.25rem] bg-surface p-1.5 shadow-card ring-1 ring-line">
        {chapters.map((chapter, i) => {
          const active = i === player.current;
          return (
            <li key={`${chapter.time}-${i}`}>
              <button
                type="button"
                disabled={!ready}
                onClick={() => player.seek(chapter.time, true)}
                aria-current={active ? "true" : undefined}
                className={`relative flex min-h-13 w-full items-center gap-3.5 rounded-xl px-3.5 py-2 text-left transition active:scale-[0.99] disabled:opacity-45 ${
                  active ? "bg-accent-soft font-semibold text-accent-ink" : "text-ink hover:bg-surface-2"
                }`}
              >
                {active && <span aria-hidden="true" className="absolute inset-y-3 left-0 w-1 rounded-r bg-accent" />}
                <span className={`w-14 shrink-0 font-mono text-[0.875rem] font-normal tabular-nums ${active ? "" : "text-ink-2"}`}>
                  {formatTimestamp(chapter.time)}
                </span>
                <span className="min-w-0 flex-1 select-text text-[1rem] leading-snug">{chapter.title}</span>
                {active && (
                  <span className="shrink-0 text-[0.8125rem] font-semibold">{player.playing ? "Playing" : "Paused"}</span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
