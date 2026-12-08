import { StudioExperience } from "@/features/studio/StudioExperience";
import { MotionConfig } from "motion/react";

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <StudioExperience />
    </MotionConfig>
  );
}
