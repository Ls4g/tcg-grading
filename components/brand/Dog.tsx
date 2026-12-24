import { DOG_POSES, type DogPose } from "@/lib/dogArt";

// One lasting object per pose: React rewrites the drawing whenever it gets a new
// one, which restarted the run every time the loading screen's timer ticked.
const MARKUP = Object.fromEntries(Object.entries(DOG_POSES).map(([pose, { art }]) => [pose, { __html: art }])) as Record<DogPose, { __html: string }>;

/** The mascot. Decorative: the words beside him always say the same thing. */
export default function Dog({ pose, className = "" }: { pose: DogPose; className?: string }) {
  return <svg viewBox={DOG_POSES[pose].viewBox} aria-hidden="true" className={`dog dog-${pose} ${className}`} dangerouslySetInnerHTML={MARKUP[pose]} />;
}
