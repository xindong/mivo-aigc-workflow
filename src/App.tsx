import { MivoAuthCallbackView } from "@/features/auth/MivoAuthCallbackView";
import { StudioExperience } from "@/features/studio/StudioExperience";
import { isMivoCallbackPage } from "@/lib/mivo-auth";
import { MotionConfig } from "motion/react";
import { useState } from "react";

export function App() {
  const [inAuthCallback, setInAuthCallback] = useState(() => isMivoCallbackPage());

  return (
    <MotionConfig reducedMotion="user">
      {inAuthCallback ? (
        <MivoAuthCallbackView onDone={() => setInAuthCallback(false)} />
      ) : (
        <StudioExperience />
      )}
    </MotionConfig>
  );
}
