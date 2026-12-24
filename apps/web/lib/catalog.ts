// Sumber tunggal untuk dropdown UI dan peta komponen vektor (PRD §7.5).
// Saat API dibuat, pindahkan file ini ke packages/catalog. Tidak boleh mengimpor React.
export const catalog = {
  version: "1.0.0",
  characters: {
    man_driver: {
      label: "Sopir",
      note: "Pria paruh baya, jaket lusuh",
      variants: { moustache_green: "Kumis, jaket hijau", beanie_blue: "Kupluk, jaket biru" },
      actions: ["IDLE", "DRIVE", "LOOK_BACK"],
    },
    woman_ghost: {
      label: "Sosok perempuan",
      note: "Rambut panjang, gaun menyentuh tanah",
      variants: { white_dress: "Gaun putih", red_shawl: "Selendang merah" },
      actions: ["IDLE", "WAVE", "LOOK_BACK"],
    },
  },
  backgrounds: {
    village_road_night: { label: "Jalan desa, malam", note: "Rumah, gunung, dan jalan aspal" },
    roadside_bamboo_night: { label: "Kebun bambu, malam", note: "Rumpun bambu tiga lapis dan kabut" },
    car_interior_night: { label: "Dalam mobil, malam", note: "Kursi depan, kursi belakang, kaca belakang" },
  },
  actions: { IDLE: "Diam", DRIVE: "Menyetir", WAVE: "Melambai", LOOK_BACK: "Menoleh ke belakang" },
  expressions: { neutral: "Netral", scared: "Takut", blank: "Kosong", angry: "Marah" },
  cameras: {
    HOLD: "Diam",
    SLOW_ZOOM_IN: "Zoom masuk pelan",
    PAN_LEFT: "Geser kiri",
    PAN_RIGHT: "Geser kanan",
    SHAKE: "Bergetar",
    FADE_OUT: "Meredup",
  },
  props: { old_car: "Mobil tua" },
  positions: { left: "Kiri", center: "Tengah", right: "Kanan", back: "Belakang" },
  facings: { left: "Ke kiri", right: "Ke kanan" },
} as const;

export type CharacterId = keyof typeof catalog.characters;
export type BackgroundId = keyof typeof catalog.backgrounds;
export type ActionId = keyof typeof catalog.actions;
export type ExpressionId = keyof typeof catalog.expressions;
export type CameraId = keyof typeof catalog.cameras;
export type PropId = keyof typeof catalog.props;
export type PositionId = keyof typeof catalog.positions;
export type FacingId = keyof typeof catalog.facings;

/** Karakter dari AI gambar. Ekspresi yang belum dibuat memakai gambar netral. */
export type AiCharacter = { id: string; name: string; description: string; createdAt: string; images: Partial<Record<ExpressionId, string>> };
/** Bila `ai` terisi, gambar itu menggantikan rig vektor `characterId` + `variant`. */
export type CastMember = { castId: string; name: string; characterId: CharacterId; variant: string; ai?: AiCharacter };
export type ShotCharacter = {
  castId: string;
  action: ActionId;
  expression: ExpressionId;
  position: PositionId;
  facing: FacingId;
};
export type Shot = {
  id: string;
  cue: string;
  background: BackgroundId;
  camera: CameraId;
  characters: ShotCharacter[];
  props: PropId[];
};
export type VoiceState = "NONE" | "GENERATING" | "READY" | "STALE";
export type Scene = {
  id: string;
  title: string;
  narration: string;
  shots: Shot[];
  voice: VoiceState;
  /** Hasil TTS: durasi dan [mulai, selesai] tiap kata tampilan, relatif terhadap awal scene. */
  audio?: { durationMs: number; words: [number, number][]; assetId?: string; url?: string; objectKey?: string };
  missing?: { requested: string; suggestion: PropId };
};

export const supportsAction = (id: CharacterId, action: ActionId) =>
  (catalog.characters[id].actions as readonly string[]).includes(action);
export const castCan = (m: CastMember, action: ActionId) => !!m.ai || supportsAction(m.characterId, action);
