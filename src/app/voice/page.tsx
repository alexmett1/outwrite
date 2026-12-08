import type { Metadata } from "next";
import { VoiceView } from "@/components/voice/voice-view";

export const metadata: Metadata = { title: "My Voice" };

export default function VoicePage() {
  return <VoiceView />;
}
