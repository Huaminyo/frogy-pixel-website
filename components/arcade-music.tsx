'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

type MusicRuntime = {
  context: AudioContext
  master: GainNode
  timer: number | null
  step: number
  nextNoteAt: number
}

const melody = [76, 79, 83, 79, 74, 79, 86, 79, 76, 79, 83, 88, 86, 83, 79, 74]
const bassline = [48, 0, 0, 0, 48, 0, 0, 0, 45, 0, 0, 0, 45, 0, 0, 0]

function playNote(context: AudioContext, destination: GainNode, midi: number, at: number, duration: number, volume: number, type: OscillatorType) {
  const oscillator = context.createOscillator()
  const envelope = context.createGain()
  oscillator.type = type
  oscillator.frequency.setValueAtTime(440 * 2 ** ((midi - 69) / 12), at)
  envelope.gain.setValueAtTime(0.0001, at)
  envelope.gain.exponentialRampToValueAtTime(volume, at + 0.012)
  envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration)
  oscillator.connect(envelope)
  envelope.connect(destination)
  oscillator.start(at)
  oscillator.stop(at + duration + 0.02)
}

function scheduleStep(runtime: MusicRuntime) {
  const step = runtime.step
  const at = runtime.nextNoteAt
  const note = melody[step]
  if (note) playNote(runtime.context, runtime.master, note, at, 0.105, 0.24, 'square')
  const bass = bassline[step]
  if (bass) playNote(runtime.context, runtime.master, bass, at, 0.22, 0.2, 'triangle')
  if (step === 0 || step === 8) playNote(runtime.context, runtime.master, 36, at, 0.12, 0.32, 'sine')
  runtime.step = (step + 1) % melody.length
  runtime.nextNoteAt += 0.125
}

export function ArcadeMusicToggle() {
  const [enabled, setEnabled] = useState(true)
  const [audioStatus, setAudioStatus] = useState('waiting')
  const enabledRef = useRef(true)
  const runtimeRef = useRef<MusicRuntime | null>(null)
  const suspendTimerRef = useRef<number | null>(null)

  const startMusic = useCallback(async () => {
    if (!enabledRef.current || typeof window === 'undefined' || !window.AudioContext) return
    let runtime = runtimeRef.current
    if (!runtime) {
      const context = new window.AudioContext()
      const master = context.createGain()
      master.gain.value = 0.0001
      master.connect(context.destination)
      runtime = { context, master, timer: null, step: 0, nextNoteAt: context.currentTime + 0.04 }
      runtimeRef.current = runtime
    }
    if (suspendTimerRef.current !== null) {
      window.clearTimeout(suspendTimerRef.current)
      suspendTimerRef.current = null
    }
    try {
      if (runtime.context.state !== 'running') await runtime.context.resume()
      if (!enabledRef.current) {
        await runtime.context.suspend()
        return
      }
      const now = runtime.context.currentTime
      runtime.master.gain.cancelScheduledValues(now)
      runtime.master.gain.setValueAtTime(Math.max(runtime.master.gain.value, 0.0001), now)
      runtime.master.gain.linearRampToValueAtTime(0.12, now + 0.18)
      if (runtime.timer === null) {
        runtime.nextNoteAt = now + 0.04
        const schedule = () => {
          const currentTime = runtime?.context.currentTime ?? 0
          if (runtime && runtime.nextNoteAt < currentTime - 0.2) runtime.nextNoteAt = currentTime + 0.02
          while (runtime && runtime.nextNoteAt < currentTime + 0.12) scheduleStep(runtime)
        }
        schedule()
        runtime.timer = window.setInterval(schedule, 25)
      }
      setAudioStatus('playing')
    } catch {
      setAudioStatus('unavailable')
    }
  }, [])

  const stopMusic = useCallback(() => {
    const runtime = runtimeRef.current
    if (!runtime) {
      setAudioStatus('off')
      return
    }
    if (runtime.timer !== null) {
      window.clearInterval(runtime.timer)
      runtime.timer = null
    }
    const now = runtime.context.currentTime
    runtime.master.gain.cancelScheduledValues(now)
    runtime.master.gain.setValueAtTime(Math.max(runtime.master.gain.value, 0.0001), now)
    runtime.master.gain.linearRampToValueAtTime(0.0001, now + 0.16)
    if (suspendTimerRef.current !== null) window.clearTimeout(suspendTimerRef.current)
    suspendTimerRef.current = window.setTimeout(() => {
      void runtime.context.suspend()
      suspendTimerRef.current = null
    }, 190)
    setAudioStatus('off')
  }, [])

  useEffect(() => {
    const startAfterInAppGesture = (event: Event) => {
      const target = event.target
      const header = document.querySelector('.site-header')
      const main = document.querySelector('main#top')
      if (!(target instanceof Node) || !(header?.contains(target) || main?.contains(target))) return
      if (enabledRef.current) void startMusic()
    }
    window.addEventListener('pointerdown', startAfterInAppGesture)
    window.addEventListener('keydown', startAfterInAppGesture)
    return () => {
      window.removeEventListener('pointerdown', startAfterInAppGesture)
      window.removeEventListener('keydown', startAfterInAppGesture)
      if (runtimeRef.current?.timer !== null && runtimeRef.current) window.clearInterval(runtimeRef.current.timer as number)
      if (suspendTimerRef.current !== null) window.clearTimeout(suspendTimerRef.current)
      if (runtimeRef.current) void runtimeRef.current.context.close()
    }
  }, [startMusic])

  function toggleMusic() {
    const nextEnabled = !enabledRef.current
    enabledRef.current = nextEnabled
    setEnabled(nextEnabled)
    if (nextEnabled) void startMusic()
    else stopMusic()
  }

  return (
    <button
      className="music-toggle"
      type="button"
      aria-label={enabled ? 'Turn background music off' : 'Turn background music on'}
      aria-pressed={enabled}
      data-audio-status={audioStatus}
      onClick={toggleMusic}
    >
      <span className={`music-toggle-bars${enabled ? ' is-active' : ''}`} aria-hidden="true"><i /><i /><i /></span>
      <span className="music-toggle-label">MUSIC {enabled ? 'ON' : 'OFF'}</span>
    </button>
  )
}
