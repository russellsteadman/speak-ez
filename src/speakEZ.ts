import { splitSentences, validateLocale } from "./utils";

class SpeakTTS {
  private _shouldSplitSentences: boolean = true;
  get shouldSplitSentences(): boolean {
    return this._shouldSplitSentences;
  }

  private _lang: string | undefined = undefined;
  get lang(): string | undefined {
    return this._lang;
  }

  private _volume: number | undefined = 1;
  get volume(): number | undefined {
    return this._volume;
  }

  private _rate: number | undefined = 1;
  get rate(): number | undefined {
    return this._rate;
  }

  private _pitch: number | undefined = 1;
  get pitch(): number | undefined {
    return this._pitch;
  }

  private _voice: SpeechSynthesisVoice | undefined = undefined;
  get voice(): SpeechSynthesisVoice | undefined {
    return this._voice;
  }

  /** Check if browser supports Speech Synthesis API */
  get isSupportedBrowser(): boolean {
    return "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  }

  /** Get list of available voices from Speech Synthesis API. This may be empty if voices have not been loaded yet via `.init()`. */
  get voices(): SpeechSynthesisVoice[] {
    return speechSynthesis.getVoices();
  }

  /** Initialize the speech synthesis with optional configuration */
  async init(config: {
    lang?: string;
    volume?: number;
    rate?: number;
    pitch?: number;
    voice?: string | SpeechSynthesisVoice;
    shouldSplitSentences?: boolean;
    voiceLoadTimeoutInMilliseconds?: number;
  }) {
    if (!this.isSupportedBrowser) {
      throw new Error(
        "Speech Synthesis is not supported in this browser. See https://caniuse.com/speech-synthesis for more details."
      );
    }

    if (config?.lang) this.lang = config.lang;
    if (config?.voice) this.voice = config.voice;
    if (config?.volume) this.volume = config.volume;
    if (config?.rate) this.rate = config.rate;
    if (config?.pitch) this.pitch = config.pitch;
    if (config?.shouldSplitSentences)
      this.shouldSplitSentences = config.shouldSplitSentences;

    if (this.voices.length === 0)
      await this.loadVoices(config.voiceLoadTimeoutInMilliseconds ?? 1000);
  }

  private async fetchVoices(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 100));

    if (this.voices.length === 0) {
      throw new Error("Unable to load voices from Speech Synthesis API");
    }
  }

  private async loadVoices(timeoutInMilliseconds = 1000): Promise<void> {
    return Promise.all([
      Promise.any([
        // Try to fetch voices by checking
        this.fetchVoices().catch(() => this.fetchVoices()),

        // Or wait for the onvoiceschanged event
        new Promise<void>((resolve) => {
          speechSynthesis.addEventListener("voiceschanged", () => {
            if (this.voices.length > 0) resolve();
          });
        }),
      ]),

      // Timeout promise
      new Promise((_, reject) => {
        setTimeout(() => {
          reject(
            "Timed out waiting for voices to load from Speech Synthesis API"
          );
        }, timeoutInMilliseconds);
      }),
    ]).then(([voices]) => voices);
  }

  set voice(voice: string | SpeechSynthesisVoice) {
    let synthesisVoice;
    const voices = speechSynthesis.getVoices();

    if (typeof voice === "string") {
      synthesisVoice = voices.find((v) => v.name === voice);
    } else if (
      typeof voice === "object" &&
      voice instanceof SpeechSynthesisVoice
    ) {
      synthesisVoice = voice;
    } else {
      throw "Error setting voice. The voice you passed is not valid.";
    }

    if (synthesisVoice) {
      this._voice = synthesisVoice;
    } else {
      throw "Error setting voice. The voice you passed is not valid or the voices have not been loaded yet.";
    }
  }

  set lang(lang: string) {
    lang = lang.replace("_", "-"); // some Android versions seem to ignore BCP 47 and use an underscore character in language tag
    if (validateLocale(lang)) {
      this._lang = lang;
    } else {
      throw "Error setting language. Please verify your locale is BCP47 format (http://schneegans.de/lv/?tags=es-FR&format=text)";
    }
  }

  set volume(volume: string | number) {
    volume = typeof volume === "string" ? parseFloat(volume) : volume;
    if (!Number.isNaN(volume) && volume >= 0 && volume <= 1) {
      this._volume = volume;
    } else {
      throw "Error setting volume. Please verify your volume value is a number between 0 and 1.";
    }
  }

  set rate(rate: string | number) {
    rate = typeof rate === "string" ? parseFloat(rate) : rate;
    if (!Number.isNaN(rate) && rate >= 0 && rate <= 10) {
      this._rate = rate;
    } else {
      throw "Error setting rate. Please verify your volume value is a number between 0 and 10.";
    }
  }

  set pitch(pitch: string | number) {
    pitch = typeof pitch === "string" ? parseFloat(pitch) : pitch;
    if (!Number.isNaN(pitch) && pitch >= 0 && pitch <= 2) {
      this._pitch = pitch;
    } else {
      throw "Error setting pitch. Please verify your pitch value is a number between 0 and 2.";
    }
  }

  set shouldSplitSentences(shouldSplitSentences: boolean) {
    this._shouldSplitSentences = shouldSplitSentences;
  }

  speak(
    text: string,
    {
      listeners,
      interrupt,
    }: {
      listeners?: SpeechSynthesisUtteranceEventMap;
      interrupt?: boolean;
    } = {}
  ) {
    text = text.trim();
    interrupt = interrupt ?? false;

    if (!text) return;

    // Stop current speech
    if (interrupt) this.cancel();

    // Split into sentences (for better result and bug with some versions of chrome)
    const utterances: SpeechSynthesisUtterance[] = [];
    const sentences = this.shouldSplitSentences ? splitSentences(text) : [text];

    for (const [index, sentence] of sentences.entries()) {
      const isFirst = index === 0;
      const isLast = index === sentences.length - 1;

      const utterance = new SpeechSynthesisUtterance();

      if (this._voice) utterance.voice = this._voice;
      if (this.lang) utterance.lang = this.lang;
      if (typeof this.volume === "number") utterance.volume = this.volume; // 0 to 1
      if (typeof this.rate === "number") utterance.rate = this.rate; // 0.1 to 10
      if (typeof this.pitch === "number") utterance.pitch = this.pitch; //0 to 2

      utterance.text = sentence;

      for (const [type, listener] of Object.entries(listeners ?? {})) {
        if (type === "start") {
          if (isFirst) {
            utterance.addEventListener(type, listener);
          }
        } else if (type === "end") {
          if (isLast) {
            utterance.addEventListener(type, listener);
          }
        } else {
          utterance.addEventListener(type, listener);
        }
      }

      utterances.push(utterance);

      speechSynthesis.speak(utterance);
    }
  }

  get pending() {
    return speechSynthesis.pending;
  }

  get paused() {
    return speechSynthesis.paused;
  }

  get speaking() {
    return speechSynthesis.speaking;
  }

  pause() {
    speechSynthesis.pause();
  }

  resume() {
    speechSynthesis.resume();
  }

  cancel() {
    speechSynthesis.cancel();
  }
}

export default SpeakTTS;
