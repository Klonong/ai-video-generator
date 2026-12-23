import "@fontsource-variable/geist";
import { cancelRender, Composition, continueRender, delayRender, registerRoot } from "remotion";
import { StoryVideo, type StoryProps } from "@/components/video/story-video";
import { buildTimeline, FPS } from "@/lib/timeline";

// Font harus siap sebelum frame pertama, kalau tidak subtitle memakai font cadangan.
const handle = delayRender("Memuat font Geist");
document.fonts.load('800 74px "Geist Variable"').then((f) => (f.length ? continueRender(handle) : cancelRender(new Error("Font Geist tidak ditemukan")))).catch(cancelRender);
document.documentElement.style.setProperty("--font-geist-sans", '"Geist Variable"');

registerRoot(() => (
  <Composition
    id="Story" component={StoryVideo} fps={FPS} width={1080} height={1920} durationInFrames={1}
    defaultProps={{ scenes: [], cast: [], caption: { size: 74, active: "#e0523f", bottom: 330, outline: true, uppercase: false } } as StoryProps}
    calculateMetadata={({ props }) => ({ durationInFrames: buildTimeline(props.scenes).durationInFrames })}
  />
));
