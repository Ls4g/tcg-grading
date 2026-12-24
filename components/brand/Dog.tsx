import { DOG_POSES, type DogPose } from "@/lib/dogArt";

/** The mascot. Decorative: the words beside him always say the same thing. */
export default function Dog({ pose, className = "" }: { pose: DogPose; className?: string }) {
  const { viewBox, art } = DOG_POSES[pose];
  return <svg viewBox={viewBox} aria-hidden="true" className={`dog dog-${pose} ${className}`} dangerouslySetInnerHTML={{ __html: art }} />;
}
