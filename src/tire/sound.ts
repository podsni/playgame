export class TireSound {
  private context?: AudioContext;
  private wind?: GainNode;
  private roll?: GainNode;
  private tone?: OscillatorNode;
  enabled = false;

  async toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) {
      this.update(0, 0);
      return;
    }
    try {
      if (!this.context) this.setup();
      await this.context?.resume();
    } catch {
      this.enabled = false;
    }
  }

  private setup() {
    const context = new AudioContext();
    this.context = context;
    const sample = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const signal = sample.getChannelData(0);
    let last = 0;
    for (let i = 0; i < signal.length; i++) {
      last = .89 * last + (Math.random() * 2 - 1) * .11;
      signal[i] = last;
    }
    const noise = context.createBufferSource();
    noise.buffer = sample;
    noise.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 680;
    this.wind = context.createGain();
    this.wind.gain.value = 0;
    noise.connect(filter).connect(this.wind).connect(context.destination);
    noise.start();
    this.tone = context.createOscillator();
    this.tone.type = 'triangle';
    this.roll = context.createGain();
    this.roll.gain.value = 0;
    this.tone.connect(this.roll).connect(context.destination);
    this.tone.start();
  }

  update(speed: number, air: number) {
    if (!this.context || !this.roll || !this.wind || !this.tone) return;
    const now = this.context.currentTime;
    const rate = this.enabled ? Math.min(1, speed / 33) : 0;
    this.roll.gain.setTargetAtTime(rate * (air > .65 ? .007 : .054), now, .085);
    this.wind.gain.setTargetAtTime(rate * (air > .65 ? .16 : .040), now, .14);
    this.tone.frequency.setTargetAtTime(34 + speed * 2.4, now, .09);
  }

  impact(strength: number) {
    if (!this.context || !this.enabled) return;
    const context = this.context;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(66 + Math.min(33, strength), now);
    oscillator.frequency.exponentialRampToValueAtTime(31, now + .16);
    gain.gain.setValueAtTime(Math.min(.25, .032 + strength * .008), now);
    gain.gain.exponentialRampToValueAtTime(.001, now + .23);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(now + .24);
  }

  close() {
    void this.context?.close();
  }
}
