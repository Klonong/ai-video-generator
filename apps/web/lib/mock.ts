import type { ActionId, BackgroundId, CameraId, CastMember, ExpressionId, FacingId, PositionId, PropId, Scene, Shot, VoiceState } from "./catalog";

import type { CaptionStyle } from "@/components/video/story-video";

export type ProjectStatus = "DRAFT" | "SCRIPT_REVIEW" | "ASSET_GENERATION" | "EDITING" | "RENDERING" | "COMPLETED";
export type RenderState = "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED_RETRYABLE" | "FAILED_FINAL" | "CANCEL_REQUESTED" | "UNKNOWN" | "CANCELLED";
export const RENDER_STAGES = ["Snapshot timeline", "Siapkan media", "Render frame", "Pemeriksaan media", "Simpan video"] as const;
export type Render = {
  id: string;
  revision: number;
  state: RenderState;
  stage: number; // indeks RENDER_STAGES yang sedang berjalan
  createdAt: string;
  durationMs: number;
  jobId?: string;
  progress?: number;
  downloadUrl?: string;
  sizeMb?: number;
  error?: { code: string; message: string };
};
export type Mix = { music: string; musicVolume: number; sfxVolume: number; voiceVolume: number; duck: boolean; muted: boolean; musicAssetId?: string; musicObjectKey?: string };
export type Project = {
  id: string;
  title: string;
  topic: string;
  language: "id" | "en";
  targetSec: 30 | 60;
  tone: string;
  voice: string;
  maxUsd: number;
  status: ProjectStatus;
  archived?: boolean;
  fiction: boolean;
  updatedAt: string;
  cost: { estimated: number; reserved: number; actual: number | null };
  cast: CastMember[];
  scenes: Scene[];
  scriptApproved: boolean;
  storyboardApproved: boolean;
  renders: Render[];
  mix: Mix;
  caption?: CaptionStyle;
  version?: number;
  jobs?: StudioJob[];
};

export type StudioJob = {
  id: string;
  stage: "GENERATE_SCRIPT" | "GENERATE_VOICE" | "RENDER" | "CLEANUP";
  status: RenderState;
  progress: number;
  error?: { code: string; message: string };
};

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  DRAFT: "Draf",
  SCRIPT_REVIEW: "Tinjau naskah",
  ASSET_GENERATION: "Membuat suara",
  EDITING: "Diedit",
  RENDERING: "Dirender",
  COMPLETED: "Selesai",
};
export const VOICES = { "narrator-id-berat": "Bayu, berat dan pelan", "narrator-id-lembut": "Ratna, lembut", "narrator-en-low": "Alden, English, low" };
export const TONES = { mencekam: "Mencekam", misterius: "Misterius", sendu: "Sendu" };
export const MUSIC = { night_ambience: "Ambience malam", low_drone: "Dengung rendah", none: "Tanpa musik" };
export const defaultMix: Mix = { music: "night_ambience", musicVolume: 32, sfxVolume: 55, voiceVolume: 100, duck: true, muted: false };

type C = [castId: string, action: ActionId, expression: ExpressionId, position: PositionId, facing: FacingId];
let n = 0;
export const newId = (prefix: string) => `${prefix}_${(++n).toString(36)}`;

const shot = (cue: string, background: BackgroundId, camera: CameraId, characters: C[] = [], props: PropId[] = []): Shot => ({
  id: newId("shot"), cue, background, camera, props,
  characters: characters.map(([castId, action, expression, position, facing]) => ({ castId, action, expression, position, facing })),
});
const scene = (title: string, narration: string, shots: Shot[], voice: VoiceState = "READY", missing?: Scene["missing"]): Scene => ({ id: newId("scene"), title, narration, shots, voice, missing });

const V = "village_road_night", B = "roadside_bamboo_night", I = "car_interior_night";

export const demoCast = (): CastMember[] => [
  { castId: "damar", name: "Damar", characterId: "man_driver", variant: "moustache_green" },
  { castId: "sosok", name: "Sosok", characterId: "woman_ghost", variant: "white_dress" },
];

/** Demo PRD §16.2. Dipakai juga sebagai pengganti keluaran LLM sampai adapter-nya tersambung. */
export const demoScenes = (voice: VoiceState = "READY"): Scene[] => [
  scene("Hook", "Jangan pernah berhenti untuk perempuan ini.", [shot("Jangan pernah", V, "SLOW_ZOOM_IN", [["sosok", "WAVE", "blank", "back", "left"]])], voice),
  scene("Awal", "Malam itu Damar pulang lewat jalan desa yang seharusnya kosong.", [shot("Malam itu", V, "PAN_RIGHT", [["damar", "DRIVE", "neutral", "left", "right"]], ["old_car"])], voice),
  scene("Penemuan", "Di tepi kebun bambu, seseorang berdiri. Ia tidak bergerak, tidak berkedip.", [
    shot("Di tepi", B, "HOLD", [["sosok", "IDLE", "blank", "back", "left"]]),
    shot("Ia tidak bergerak", B, "SLOW_ZOOM_IN", [["sosok", "IDLE", "blank", "center", "left"]]),
  ], voice),
  scene("Mendekat", "Damar menginjak gas. Tangannya dingin di setir.", [shot("Damar menginjak", I, "SLOW_ZOOM_IN", [["damar", "DRIVE", "scared", "left", "right"]])], voice),
  scene("Tegang", "Lalu terdengar napas, tepat dari kursi belakang.", [shot("Lalu terdengar", I, "HOLD", [["damar", "LOOK_BACK", "scared", "left", "left"]])], voice),
  scene("Terungkap", "Pak, rumah saya sudah lewat.", [shot("Pak", I, "SHAKE", [["damar", "IDLE", "scared", "left", "right"], ["sosok", "IDLE", "angry", "back", "left"]])], voice),
  scene("Penutup", "Mobil itu ditemukan pagi harinya. Mesinnya masih menyala.", [
    shot("Mobil itu", V, "HOLD", [], ["old_car"]),
    shot("Mesinnya masih", V, "FADE_OUT"),
  ], voice),
];

const cast = (a: [string, string], b: [string, string]): CastMember[] => [
  { castId: "damar", name: a[0], characterId: "man_driver", variant: a[1] },
  { castId: "sosok", name: b[0], characterId: "woman_ghost", variant: b[1] },
];

const base = { language: "id", targetSec: 60, tone: "mencekam", voice: "narrator-id-berat", maxUsd: 1, fiction: true, mix: defaultMix, renders: [] as Render[] } as const;

export const initialProjects: Project[] = [
  {
    ...base, id: "penumpang-terakhir", title: "Penumpang Terakhir", topic: "Cerita horor fiksi tentang penumpang misterius di jalan desa",
    targetSec: 30, status: "EDITING", updatedAt: "2026-12-23T08:42:00Z", cost: { estimated: 0.14, reserved: 0, actual: 0.11 },
    cast: demoCast(), scenes: demoScenes(), scriptApproved: true, storyboardApproved: true,
    renders: [
      { id: "r2", revision: 2, state: "FAILED_RETRYABLE", stage: 1, createdAt: "2026-12-23T07:15:00Z", durationMs: 33400, error: { code: "RENDER_FAILED", message: "Worker kehabisan memori di frame 612. Snapshot tetap aman, jadi render bisa diulang tanpa biaya AI." } },
      { id: "r1", revision: 1, state: "SUCCEEDED", stage: 5, createdAt: "2026-12-22T14:03:00Z", durationMs: 31800, sizeMb: 18.7 },
    ],
  },
  {
    ...base, id: "andong-tengah-malam", title: "Andong Tengah Malam", topic: "Kusir andong yang menjemput penumpang lewat pukul dua belas",
    status: "SCRIPT_REVIEW", updatedAt: "2026-12-22T16:20:00Z", cost: { estimated: 0.19, reserved: 0, actual: null },
    cast: cast(["Karto", "beanie_blue"], ["Mirah", "red_shawl"]), scriptApproved: false, storyboardApproved: false,
    scenes: [
      scene("Hook", "Andong itu selalu lewat pukul dua belas.", [shot("Andong itu", V, "PAN_LEFT")], "NONE", { requested: "andong_tua", suggestion: "old_car" }),
      scene("Kusir", "Karto menunggu di tepi jalan, sendirian.", [shot("Karto menunggu", V, "SLOW_ZOOM_IN", [["damar", "IDLE", "neutral", "center", "right"]])], "NONE"),
      scene("Penumpang", "Mirah datang tanpa suara langkah.", [shot("Mirah datang", B, "HOLD", [["sosok", "IDLE", "neutral", "right", "left"]])], "NONE"),
      scene("Twist", "Karto baru sadar, Mirah dimakamkan tadi sore.", [shot("Karto baru", B, "SHAKE", [["damar", "LOOK_BACK", "scared", "left", "left"], ["sosok", "WAVE", "angry", "back", "left"]])], "NONE"),
    ],
  },
  {
    ...base, id: "selendang-merah", title: "Selendang Merah", topic: "Selendang yang selalu kembali ke pemiliknya",
    targetSec: 30, status: "COMPLETED", updatedAt: "2026-12-19T10:05:00Z", cost: { estimated: 0.12, reserved: 0, actual: 0.13 },
    cast: cast(["Wiryo", "moustache_green"], ["Lastri", "red_shawl"]), scriptApproved: true, storyboardApproved: true,
    scenes: [
      scene("Hook", "Selendang merah itu sudah tiga kali ia buang.", [shot("Selendang merah", B, "SLOW_ZOOM_IN", [["sosok", "IDLE", "neutral", "center", "right"]])]),
      scene("Kembali", "Setiap pagi, benda itu kembali terlipat di kursi mobilnya.", [shot("Setiap pagi", I, "HOLD", [["damar", "LOOK_BACK", "neutral", "left", "right"]])]),
      scene("Penutup", "Malam keempat, pemiliknya ikut datang.", [shot("Malam keempat", V, "SHAKE", [["sosok", "WAVE", "angry", "center", "left"]])]),
    ],
    renders: [{ id: "r1", revision: 1, state: "SUCCEEDED", stage: 5, createdAt: "2026-12-19T10:04:00Z", durationMs: 29200, sizeMb: 16.3 }],
  },
  {
    ...base, id: "suara-kebun-bambu", title: "Suara dari Kebun Bambu", topic: "Panggilan yang hanya terdengar oleh satu orang",
    status: "ASSET_GENERATION", updatedAt: "2026-12-21T09:31:00Z", cost: { estimated: 0.17, reserved: 0.08, actual: 0.04 },
    cast: cast(["Jarwo", "beanie_blue"], ["Suara", "white_dress"]), scriptApproved: true, storyboardApproved: true,
    scenes: [
      scene("Hook", "Kalau namamu dipanggil dari kebun ini, jangan menjawab.", [shot("Kalau namamu", B, "PAN_LEFT")]),
      scene("Jarwo", "Jarwo menjawab.", [shot("Jarwo menjawab", B, "SLOW_ZOOM_IN", [["damar", "LOOK_BACK", "scared", "center", "right"]])], "NONE"),
      scene("Balasan", "Sekarang suara itu memakai namanya untuk memanggil orang lain.", [shot("Sekarang suara", B, "HOLD", [["sosok", "WAVE", "blank", "back", "left"]])], "NONE"),
    ],
  },
  {
    ...base, id: "pos-ronda", title: "Giliran Ronda", topic: "Lima orang ronda, enam bayangan",
    status: "DRAFT", updatedAt: "2026-12-18T13:47:00Z", cost: { estimated: 0.16, reserved: 0, actual: null },
    cast: cast(["Slamet", "beanie_blue"], ["Bayangan", "white_dress"]), scenes: [], scriptApproved: false, storyboardApproved: false,
  },
];
