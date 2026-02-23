// ─── audioGuidance.ts ─────────────────────────────────────────────────────────
// Audio-guidance engine built on the Web Speech API (SpeechSynthesis).
//
// Design:
//   • AudioEngine class — lifecycle-safe wrapper around window.speechSynthesis
//   • generateInstructions — pure function that derives what to say from nav state
//
// Cooldown strategy: each instruction is keyed; a minimum delay between
// repetitions prevents the engine from repeating the same phrase every GPS tick.

import type { NavState, UpcomingTurn } from '../types';
import { turnToVoiceInstruction }       from './turnDetector';

// ─── Cooldowns ────────────────────────────────────────────────────────────────

const COOLDOWNS: Record<string, number> = {
  turn:      15_000, // 15 s between two turn announcements
  deviation: 20_000, // 20 s between two off-route alerts
  arrival:   60_000, // announce once per navigation session
  straight:  30_000, // 30 s between "continue straight"
};

// Distances (metres) at which a turn announcement is triggered
const TURN_ALERT_DISTANCES = [200, 100, 50] as const;

// ─── AudioEngine ──────────────────────────────────────────────────────────────

export class AudioEngine {
  private enabled     = true;
  private lastSpoken  = new Map<string, number>();

  // ── Capability check ───────────────────────────────────────────────────────

  isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  // ── Core speak ────────────────────────────────────────────────────────────

  /**
   * Speaks `text` using SpeechSynthesis if the cooldown for `key` has expired.
   *
   * @param text       - Text to speak (French)
   * @param key        - Unique instruction key for cooldown tracking
   * @param cooldownMs - Override the default cooldown (milliseconds)
   */
  speak(text: string, key: string, cooldownMs?: number): void {
    if (!this.enabled || !this.isSupported()) return;

    const last    = this.lastSpoken.get(key) ?? 0;
    const cooldown = cooldownMs ?? COOLDOWNS[key.split(':')[0]] ?? 10_000;

    if (Date.now() - last < cooldown) return;

    window.speechSynthesis.cancel();

    const utterance  = new SpeechSynthesisUtterance(text);
    utterance.lang   = 'fr-FR';
    utterance.rate   = 1.0;
    utterance.pitch  = 1.0;
    utterance.volume = 1.0;

    const voices  = window.speechSynthesis.getVoices();
    const frVoice = voices.find(v => v.lang.startsWith('fr'));
    if (frVoice) utterance.voice = frVoice;

    window.speechSynthesis.speak(utterance);
    this.lastSpoken.set(key, Date.now());
  }

  // ── Toggle ────────────────────────────────────────────────────────────────

  /**
   * Toggles audio on/off and returns the new enabled state.
   */
  toggle(): boolean {
    this.enabled = !this.enabled;
    if (!this.enabled && this.isSupported()) {
      window.speechSynthesis.cancel();
    }
    return this.enabled;
  }

  // ── Cancel ────────────────────────────────────────────────────────────────

  /**
   * Cancels any ongoing speech and resets cooldowns.
   * Call this when navigation stops or the module is destroyed.
   */
  cancel(): void {
    if (this.isSupported()) {
      window.speechSynthesis.cancel();
    }
    this.lastSpoken.clear();
  }
}

// ─── generateInstructions ─────────────────────────────────────────────────────

/**
 * Pure function: derives the list of audio instructions to speak from the
 * current navigation state and upcoming turn.
 *
 * Callers iterate the array and call `AudioEngine.speak()` for each entry.
 */
export function generateInstructions(
  navState: NavState,
  upcoming: UpcomingTurn | null,
): Array<{ text: string; key: string; cooldown: number }> {
  const instructions: Array<{ text: string; key: string; cooldown: number }> = [];

  // 1. Arrival — highest priority
  if (navState.arrived) {
    instructions.push({
      text:     'Vous êtes arrivé à destination.',
      key:      'arrival',
      cooldown: COOLDOWNS['arrival'],
    });
    return instructions;
  }

  // 2. Off-route alert
  if (navState.isDeviated) {
    instructions.push({
      text:     `Vous avez quitté l'itinéraire. Vous êtes à ${Math.round(navState.distanceToRouteM)} mètres de la route.`,
      key:      'deviation',
      cooldown: COOLDOWNS['deviation'],
    });
    return instructions;
  }

  // 3. Upcoming turn — check each alert distance
  if (upcoming !== null) {
    const alertDistance = TURN_ALERT_DISTANCES.find(d => {
      const margin = d * 0.3;
      return upcoming.distanceAhead <= d + margin && upcoming.distanceAhead >= d - margin;
    });

    if (alertDistance !== undefined) {
      const voiceText = turnToVoiceInstruction(upcoming.type, upcoming.distanceAhead);
      if (voiceText !== null) {
        instructions.push({
          text:     voiceText,
          key:      `turn:${upcoming.index}:${alertDistance}`,
          cooldown: COOLDOWNS['turn'],
        });
      }
    }
  }

  // 4. Continue straight (background instruction)
  if (instructions.length === 0 && upcoming === null && navState.remainingDistanceM > 200) {
    instructions.push({
      text:     'Continuez tout droit.',
      key:      'straight',
      cooldown: COOLDOWNS['straight'],
    });
  }

  return instructions;
}
