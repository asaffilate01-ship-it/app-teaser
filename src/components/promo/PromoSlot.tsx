import { useEffect, useRef, useState } from "react";
import {
  promoDwellMs,
  promoViewabilityMs,
  promoViewable,
  type PromoItem,
  type PromoSlot as Slot,
} from "@/lib/promo-targeting";

/**
 * One rotating ad banner (top or side). Images and GIFs stay for their set time; MP4s play muted
 * to the end (capped at a minute). House adverts are text cards from CricLume.
 */
export function PromoSlot({
  items,
  slot,
  onPlay,
  variant = "page",
  className = "",
}: {
  items: PromoItem[];
  slot: Slot;
  onPlay?: (creativeId: string) => void;
  variant?: "page" | "ground";
  className?: string;
}) {
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const playable = items.filter((item) => !failed.has(item.creativeId));
  const current = playable.length ? playable[index % playable.length] : undefined;
  const currentId = current?.creativeId ?? "none";
  const currentKind = current?.kind;
  const mediaKey = current ? `${current.creativeId}:${index}:${current.url}` : "";
  const hasCurrent = Boolean(current);
  const slotRef = useRef<HTMLElement | null>(null);
  const intersectionRef = useRef(0);
  const readyRef = useRef<string | null>(null);
  const lastReported = useRef<string | null>(null);
  const [intersectionRatio, setIntersectionRatio] = useState(0);
  const [documentVisible, setDocumentVisible] = useState(false);
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const mediaReady = currentKind === "house" || readyKey === mediaKey;

  useEffect(() => {
    const update = () => setDocumentVisible(document.visibilityState === "visible");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  useEffect(() => {
    const element = slotRef.current;
    if (!hasCurrent || !element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const ratio = entry?.isIntersecting ? entry.intersectionRatio : 0;
        intersectionRef.current = ratio;
        setIntersectionRatio(ratio);
      },
      { threshold: [0, 0.5, 1] },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      intersectionRef.current = 0;
    };
  }, [hasCurrent]);

  // Selection is not a play: wait until the media has loaded or started playing,
  // the document is visible and at least half of the slot remains in view.
  useEffect(() => {
    if (!currentKind || !onPlay || lastReported.current === mediaKey) return;
    if (!promoViewable({ documentVisible, intersectionRatio, mediaReady })) return;
    const timer = window.setTimeout(() => {
      if (
        lastReported.current === mediaKey ||
        !promoViewable({
          documentVisible: document.visibilityState === "visible",
          intersectionRatio: intersectionRef.current,
          mediaReady: currentKind === "house" || readyRef.current === mediaKey,
        })
      )
        return;
      lastReported.current = mediaKey;
      onPlay(currentId);
    }, promoViewabilityMs(currentKind));
    return () => window.clearTimeout(timer);
  }, [currentId, currentKind, documentVisible, intersectionRatio, mediaKey, mediaReady, onPlay]);

  useEffect(() => {
    setIndex(0);
  }, [items]);

  const dwell = current ? promoDwellMs(current) : 0;
  useEffect(() => {
    if (!hasCurrent) return;
    const timer = window.setTimeout(
      () => setIndex((value) => (value === index ? value + 1 : value)),
      dwell,
    );
    return () => window.clearTimeout(timer);
  }, [hasCurrent, index, mediaKey, dwell]);

  if (!current) return null;
  const markReady = () => {
    readyRef.current = mediaKey;
    setReadyKey(mediaKey);
  };
  const markNotReady = () => {
    if (readyRef.current === mediaKey) readyRef.current = null;
    setReadyKey((value) => (value === mediaKey ? null : value));
  };
  const skip = () => {
    markNotReady();
    setFailed((prev) => new Set(prev).add(current.creativeId));
  };
  const media =
    current.kind === "house" && current.card ? (
      <span key={current.creativeId} className="promo-house">
        <span className="promo-house-brand">CricLume</span>
        <span className="promo-house-copy">
          <strong>{current.card.headline}</strong>
          <span>{current.card.line}</span>
        </span>
        {variant === "page" && <span className="promo-house-cta">{current.card.cta}</span>}
      </span>
    ) : current.kind === "video" ? (
      <video
        key={mediaKey}
        src={current.url}
        autoPlay
        muted
        playsInline
        preload="auto"
        onPlaying={markReady}
        onPause={markNotReady}
        onWaiting={markNotReady}
        onEnded={() => {
          markNotReady();
          setIndex((value) => (value === index ? value + 1 : value));
        }}
        onError={skip}
        aria-label={current.alt}
      />
    ) : (
      <img
        key={mediaKey}
        src={current.url}
        alt={current.alt}
        onLoad={markReady}
        onError={skip}
        decoding="async"
      />
    );

  const clickable = variant === "page" && current.clickUrl;
  return (
    <aside
      ref={slotRef}
      className={`promo-slot promo-slot-${slot} promo-${variant} ${className}`}
      aria-label={`Advert from ${current.advertiser}`}
    >
      {clickable ? (
        <a
          href={current.clickUrl!}
          target="_blank"
          rel="noopener noreferrer sponsored"
          className="promo-media"
        >
          {media}
        </a>
      ) : (
        <div className="promo-media">{media}</div>
      )}
      <span className="promo-tag">
        {current.source === "club"
          ? "Club sponsor"
          : current.source === "house"
            ? "CricLume"
            : "Ad"}
      </span>
    </aside>
  );
}
