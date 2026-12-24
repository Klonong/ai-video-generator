// Audio latar orisinal, disintesis dari timeline: angin, jangkrik, dengung, mesin, dan satu hentakan.
// Deterministik: spec yang sama selalu menghasilkan WAV yang sama.
const RATE = 48000;

/** `voices[i]` = { rate, samples } untuk scene i, atau undefined. Mengembalikan dua kanal float 48 kHz. */
export function synthesize(spec, timings, durationMs, voices = [], customMusic) {
  const n = Math.ceil((durationMs / 1000) * RATE);
  const out = [new Float32Array(n), new Float32Array(n)];
  if (spec.mix?.muted) return out;
  const music = spec.mix?.music ?? "night_ambience";
  const musicGain = (spec.mix?.musicVolume ?? 32) / 32;
  const sfxGain = (spec.mix?.sfxVolume ?? 55) / 55;
  const shots = spec.scenes.flatMap((s, i) => s.shots.map((x, k) => ({ ...x, ...timings[i].shots[k] })));
  const hits = shots.filter((x) => x.camera === "SHAKE").map((x) => x.startMs / 1000);
  const total = n / RATE;

  let seed = 1;
  const noise = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) / 2 ** 31);
  const smooth = 1 / (0.12 * RATE); // perpindahan antarshot 120 ms, tanpa klik
  let windL = 0, windR = 0, rumble = 0, inside = 0, engine = 0, si = 0, carPhase = 0;

  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    while (si < shots.length - 1 && t * 1000 >= shots[si].endMs) si++;
    const shot = shots[si];
    const isInside = shot.background === "car_interior_night";
    const moving = isInside || shot.props.includes("old_car");
    inside += ((isInside ? 1 : 0) - inside) * smooth;
    engine += ((moving ? 1 : 0) - engine) * smooth;

    const gust = 0.6 + 0.4 * Math.sin(t * 0.7) * Math.sin(t * 0.31 + 1);
    windL += (noise() - windL) * 0.018;
    windR += (noise() - windR) * 0.018;
    rumble += (noise() - rumble) * 0.006;

    const outside = 1 - 0.8 * inside;
    // Dua jangkrik dengan irama berbeda, kiri dan kanan
    const chirp = (rate, hz, phase) => {
      const c = (t * rate + phase) % 1;
      return c < 0.32 ? Math.sin(Math.PI * (c / 0.32)) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 31 * t)) * Math.sin(2 * Math.PI * hz * t) : 0;
    };
    const tension = 0.25 + 0.75 * (t / total);
    const drone = (Math.sin(2 * Math.PI * 55 * t) + 0.6 * Math.sin(2 * Math.PI * 58.3 * t) + 0.3 * Math.sin(2 * Math.PI * 110.7 * t)) * 0.075 * tension;
    carPhase += (2 * Math.PI * (38 + 3 * Math.sin(t * 1.9))) / RATE;
    const motor = engine * (0.6 + 0.4 * inside) * (0.09 * Math.sin(carPhase) + 0.05 * Math.sin(2 * carPhase) + 0.03 * Math.sin(3 * carPhase) + rumble * 0.9);

    let hit = 0;
    for (const h of hits) {
      const d = t - h;
      if (d >= 0 && d < 3) hit += Math.exp(-d * 2.2) * (0.5 * Math.sin(2 * Math.PI * (44 * d + 9 * (1 - Math.exp(-d * 8)))) + 0.11 * (Math.sin(2 * Math.PI * 622 * d) + Math.sin(2 * Math.PI * 659 * d) + Math.sin(2 * Math.PI * 698 * d)));
      if (d < 0 && d > -0.5) hit += noise() * 0.05 * (1 + d / 0.5) ** 2;
    }
    const fade = Math.min(1, t / 0.15, (total - t) / 1.2);
    const nature = music === "low_drone" ? 0 : sfxGain;
    const bed = customMusic?.samples.length ? customMusic.samples[i % customMusic.samples.length] * 0.3 : music === "none" ? 0 : drone;
    const mid = bed * musicGain + (motor + hit) * sfxGain;
    out[0][i] = (mid + nature * (windL * 1.1 * gust * outside + chirp(1.7, 4300, 0) * 0.02 * outside)) * fade;
    out[1][i] = (mid + nature * (windR * 1.1 * gust * outside + chirp(1.3, 4750, 0.4) * 0.02 * outside)) * fade;
  }

  // Latar turun di bawah narasi, lalu suara ditambahkan di tengah
  const bed = 2.6, duck = spec.mix?.duck === false ? 1 : 0.38;
  const voiceGain = 0.85 * (spec.mix?.voiceVolume ?? 100) / 100;
  const voice = new Float32Array(n), talk = new Float32Array(n);
  voices.forEach((v, i) => {
    if (!v) return;
    const at = Math.round((timings[i].startMs / 1000) * RATE), step = v.rate / RATE;
    const len = Math.min(n - at, Math.floor((v.samples.length - 1) / step));
    for (let k = 0; k < len; k++) {
      const p = k * step, j = Math.floor(p);
      voice[at + k] = v.samples[j] + (v.samples[j + 1] - v.samples[j]) * (p - j);
      talk[at + k] = 1;
    }
  });
  let env = 0;
  for (let i = 0; i < n; i++) {
    env += (talk[i] - env) * (talk[i] > env ? 1 / (0.06 * RATE) : 1 / (0.35 * RATE));
    const g = bed * (1 - (1 - duck) * env);
    for (const c of [0, 1]) out[c][i] = Math.tanh(out[c][i] * g + voice[i] * voiceGain);
  }
  return out;
}

export function encodeWav([l, r], gain = 1) {
  const n = l.length, buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(RATE, 24); buf.writeUInt32LE(RATE * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, l[i] * gain)) * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, r[i] * gain)) * 32767), 46 + i * 4); }
  return buf;
}

/** WAV PCM16 mono dari adapter suara. */
export function decodeWav(buf) {
  let at = 12, rate = 0;
  while (at < buf.length) {
    const id = buf.toString("ascii", at, at + 4), size = buf.readUInt32LE(at + 4);
    if (id === "fmt ") rate = buf.readUInt32LE(at + 12);
    if (id === "data") return { rate, samples: Float32Array.from({ length: size / 2 }, (_, i) => buf.readInt16LE(at + 8 + i * 2) / 32768) };
    at += 8 + size + (size % 2);
  }
  throw new Error("WAV tanpa data");
}
