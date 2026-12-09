import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import type { CommentaryLine } from "@/lib/commentary";
import { linesToSpeak, localCommentaryVoice, speechText } from "@/lib/spoken-commentary";

function voiceSnapshot(): string {
  if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) return "";
  try {
    return localCommentaryVoice(window.speechSynthesis.getVoices())?.voiceURI ?? "";
  } catch {
    return "";
  }
}

function subscribeVoices(notify: () => void) {
  if (!("speechSynthesis" in window)) return () => undefined;
  window.speechSynthesis.addEventListener("voiceschanged", notify);
  return () => window.speechSynthesis.removeEventListener("voiceschanged", notify);
}

export function ReadAloud({ lines }: { lines: CommentaryLine[] }) {
  const voiceUri = useSyncExternalStore(subscribeVoices, voiceSnapshot, () => "");
  const [enabledVoice, setEnabledVoice] = useState("");
  const [error, setError] = useState("");
  const spoken = useRef(new Set<string>());
  const on = Boolean(voiceUri && enabledVoice === voiceUri);

  useEffect(() => {
    return () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, [voiceUri]);

  useEffect(() => {
    if (!on) return;
    try {
      const voice = localCommentaryVoice(window.speechSynthesis.getVoices());
      if (!voice || voice.voiceURI !== voiceUri) return;
      const next = linesToSpeak(lines, spoken.current);
      for (const line of lines) spoken.current.add(line.id);
      for (const line of next) {
        const utterance = new SpeechSynthesisUtterance(speechText(line));
        utterance.voice = voice;
        utterance.lang = voice.lang;
        utterance.rate = 1.02;
        utterance.onerror = () => {
          window.speechSynthesis.cancel();
          setEnabledVoice("");
          setError("Read aloud stopped. Check the device voice settings.");
        };
        window.speechSynthesis.speak(utterance);
      }
    } catch {
      // Never fall back to a remote or unspecified voice.
      window.speechSynthesis.cancel();
      queueMicrotask(() => {
        setEnabledVoice("");
        setError("Read aloud is unavailable on this device.");
      });
    }
  }, [lines, on, voiceUri]);

  const toggle = () => {
    if (!voiceUri) return;
    setError("");
    if (on) {
      window.speechSynthesis.cancel();
      spoken.current.clear();
      setEnabledVoice("");
    } else {
      spoken.current.clear();
      setEnabledVoice(voiceUri);
    }
  };
  return (
    <div className="space-y-1">
      <button
        type="button"
        className="read-aloud min-h-11"
        disabled={!voiceUri}
        aria-pressed={on}
        onClick={toggle}
      >
        {on ? (
          <Volume2 className="size-4" aria-hidden="true" />
        ) : (
          <VolumeX className="size-4" aria-hidden="true" />
        )}
        {on ? "Reading out" : "Read out balls"}
      </button>
      {!voiceUri && (
        <p className="text-xs text-muted-foreground">Local English voice unavailable.</p>
      )}
      {error && (
        <p role="status" className="text-xs text-muted-foreground">
          {error}
        </p>
      )}
    </div>
  );
}
