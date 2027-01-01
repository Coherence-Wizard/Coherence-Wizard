export interface RecordedAudio {
  blob: Blob;
  arrayBuffer: ArrayBuffer;
  mimeType: string;
  extension: string;
  durationSeconds: number;
  previewUrl: string;
}

export type VisualizerCallback = (level: number) => void;
export type TimeCallback = (elapsedFormatted: string, elapsedSeconds: number) => void;

export class AudioRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private audioChunks: Blob[] = [];
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private animFrameId: number | null = null;
  private timerInterval: any = null;
  private startTime: number = 0;
  private elapsedSeconds: number = 0;
  private mimeType: string = "";
  private extension: string = "m4a";

  public isRecording: boolean = false;
  public isPaused: boolean = false;

  public onVisualizer: VisualizerCallback | null = null;
  public onTimer: TimeCallback | null = null;

  async start(): Promise<void> {
    if (this.isRecording) return;

    const format = this.selectAudioFormat();
    this.mimeType = format.mimeType;
    this.extension = format.extension;

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    this.audioChunks = [];
    const options: MediaRecorderOptions = this.mimeType ? { mimeType: this.mimeType } : {};
    this.mediaRecorder = new MediaRecorder(this.stream, options);

    this.mediaRecorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        this.audioChunks.push(event.data);
      }
    };

    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        this.audioContext = new AudioCtx();
        const source = this.audioContext.createMediaStreamSource(this.stream);
        this.analyser = this.audioContext.createAnalyser();
        this.analyser.fftSize = 256;
        source.connect(this.analyser);
        this.runVisualizerLoop();
      }
    } catch (e) {
      console.warn("AudioContext visualizer not available:", e);
    }

    this.mediaRecorder.start(200);
    this.isRecording = true;
    this.isPaused = false;
    this.startTime = Date.now();
    this.elapsedSeconds = 0;

    this.timerInterval = setInterval(() => {
      this.elapsedSeconds = Math.floor((Date.now() - this.startTime) / 1000);
      if (this.onTimer) {
        this.onTimer(this.formatTime(this.elapsedSeconds), this.elapsedSeconds);
      }
    }, 500);

    if (this.onTimer) {
      this.onTimer("00:00", 0);
    }
  }

  async stop(): Promise<RecordedAudio> {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder || !this.isRecording) {
        reject(new Error("MediaRecorder is not currently recording"));
        return;
      }

      this.mediaRecorder.onstop = async () => {
        try {
          this.cleanup();
          const finalBlob = new Blob(this.audioChunks, {
            type: this.mimeType || "audio/webm",
          });
          const arrayBuffer = await finalBlob.arrayBuffer();
          const previewUrl = URL.createObjectURL(finalBlob);

          resolve({
            blob: finalBlob,
            arrayBuffer,
            mimeType: this.mimeType || finalBlob.type,
            extension: this.extension,
            durationSeconds: this.elapsedSeconds,
            previewUrl,
          });
        } catch (err) {
          reject(err);
        }
      };

      try {
        this.mediaRecorder.stop();
      } catch (e) {
        reject(e);
      }
    });
  }

  cancel(): void {
    if (this.mediaRecorder && this.isRecording) {
      try {
        this.mediaRecorder.ondataavailable = null;
        this.mediaRecorder.onstop = null;
        this.mediaRecorder.stop();
      } catch {
        // ignore
      }
    }
    this.cleanup();
  }

  private cleanup(): void {
    this.isRecording = false;
    this.isPaused = false;

    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }

    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }

    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }

    if (this.audioContext) {
      try {
        this.audioContext.close();
      } catch {
        // ignore
      }
      this.audioContext = null;
      this.analyser = null;
    }
  }

  private runVisualizerLoop(): void {
    if (!this.analyser || !this.isRecording) return;

    const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(dataArray);

    let sum = 0;
    for (let i = 0; i < dataArray.length; i++) {
      sum += dataArray[i];
    }
    const average = sum / dataArray.length;
    const level = Math.min(100, Math.round((average / 128) * 100));

    if (this.onVisualizer) {
      this.onVisualizer(level);
    }

    this.animFrameId = requestAnimationFrame(() => this.runVisualizerLoop());
  }

  private selectAudioFormat(): { mimeType: string; extension: string } {
    if (typeof MediaRecorder === "undefined") {
      return { mimeType: "", extension: "webm" };
    }

    const candidates = [
      { mimeType: "audio/mp4", extension: "m4a" },
      { mimeType: "audio/webm;codecs=opus", extension: "webm" },
      { mimeType: "audio/webm", extension: "webm" },
      { mimeType: "audio/ogg;codecs=opus", extension: "ogg" },
      { mimeType: "audio/wav", extension: "wav" },
    ];

    for (const cand of candidates) {
      if (MediaRecorder.isTypeSupported(cand.mimeType)) {
        return cand;
      }
    }

    return { mimeType: "", extension: "webm" };
  }

  private formatTime(totalSeconds: number): string {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
}
