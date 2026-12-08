import { useEffect, useState } from "react";
import { Copy, Share2, MessageCircle } from "lucide-react";
import {
  publicScoreboardShareUrl,
  publicScoreboardWhatsAppUrl,
} from "@/lib/public-scoreboard-sharing";

/** Only mounted after the anonymous public scoreboard RPC has returned a published board. */
export function SharePublicScoreboard({ slug }: { slug: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    setUrl(publicScoreboardShareUrl(window.location.origin, slug));
  }, [slug]);

  if (!url) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setFeedback("Public scoreboard link copied.");
    } catch {
      setFeedback("Copy unavailable. Select the link below to share manually.");
    }
  };

  const share = async () => {
    if (sharing) return;
    if (typeof navigator.share !== "function") {
      await copy();
      return;
    }
    setSharing(true);
    setFeedback("");
    try {
      await navigator.share({ title: "CricLume public scoreboard", url });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setFeedback("Sharing unavailable. Use Copy link instead.");
    } finally {
      setSharing(false);
    }
  };

  return (
    <section
      aria-label="Share public scoreboard"
      className="mb-4 rounded-xl border border-border bg-card p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-foreground">Share this scoreboard</h2>
          <p className="mt-1 text-xs text-muted-foreground">Invite supporters to follow the match.</p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <button
            type="button"
            disabled={sharing}
            onClick={() => void share()}
            className="action-primary min-h-11"
          >
            <Share2 className="size-4" aria-hidden="true" /> Share
          </button>
          <button
            type="button"
            onClick={() => void copy()}
            className="action-secondary min-h-11"
          >
            <Copy className="size-4" aria-hidden="true" /> Copy link
          </button>
          <a
            href={publicScoreboardWhatsAppUrl(url)}
            target="_blank"
            rel="noopener noreferrer"
            className="action-secondary min-h-11"
          >
            <MessageCircle className="size-4" aria-hidden="true" /> WhatsApp
          </a>
        </div>
      </div>
      {feedback && (
        <div className="mt-3 space-y-2">
          <p role="status" className="text-xs text-muted-foreground">
            {feedback}
          </p>
          <input
            aria-label="Public scoreboard link"
            className="scorer-input min-h-11 w-full"
            readOnly
            value={url}
            onFocus={(event) => event.currentTarget.select()}
          />
        </div>
      )}
    </section>
  );
}
