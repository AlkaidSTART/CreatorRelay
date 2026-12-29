import { useEffect, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { Image as ImageIcon, Video } from "../../../components/Icons";
import type { ContentAsset } from "../../../types/content";

export type AssetSource =
  | { kind: "content"; packageId: string }
  | { kind: "draft"; draftId: string };

const MAX_CACHE_ENTRIES = 100;
const assetUrlCache = new Map<string, string>();
const assetInFlight = new Map<string, Promise<string>>();

export function getAssetCacheKey(source: AssetSource, assetId: string) {
  const sourceId = source.kind === "content" ? source.packageId : source.draftId;
  return `${source.kind}:${sourceId}:${assetId}`;
}

export function fetchAssetObjectUrl(
  sourceKind: AssetSource["kind"],
  sourceId: string,
  assetId: string,
  mimeType: string,
): Promise<string> {
  const key = `${sourceKind}:${sourceId}:${assetId}`;
  const cached = assetUrlCache.get(key);
  if (cached) {
    // Refresh LRU position.
    assetUrlCache.delete(key);
    assetUrlCache.set(key, cached);
    return Promise.resolve(cached);
  }
  const pending = assetInFlight.get(key);
  if (pending) return pending;

  const command = sourceKind === "content" ? "read_content_asset" : "read_platform_draft_asset";
  const args =
    sourceKind === "content"
      ? { packageId: sourceId, assetId }
      : { draftId: sourceId, assetId };

  const promise = invoke<ArrayBuffer>(command, args)
    .then((buffer) => {
      const blob = new Blob([buffer], { type: mimeType || "application/octet-stream" });
      const objectUrl = URL.createObjectURL(blob);
      assetUrlCache.set(key, objectUrl);
      while (assetUrlCache.size > MAX_CACHE_ENTRIES) {
        const oldestKey = assetUrlCache.keys().next().value;
        if (!oldestKey) break;
        const oldestUrl = assetUrlCache.get(oldestKey);
        assetUrlCache.delete(oldestKey);
        if (oldestUrl) URL.revokeObjectURL(oldestUrl);
      }
      return objectUrl;
    })
    .finally(() => {
      assetInFlight.delete(key);
    });

  assetInFlight.set(key, promise);
  return promise;
}

export function useAssetObjectUrl(source: AssetSource | null, asset: ContentAsset | null) {
  const sourceKind = source?.kind ?? null;
  const sourceId = source ? (source.kind === "content" ? source.packageId : source.draftId) : null;
  const assetId = asset?.id ?? null;
  const mimeType = asset?.mimeType ?? "";
  const cacheKey = sourceKind && sourceId && assetId ? `${sourceKind}:${sourceId}:${assetId}` : "";

  const [state, setState] = useState<{ key: string; url: string; error: string }>(() => ({
    key: cacheKey,
    url: cacheKey ? (assetUrlCache.get(cacheKey) ?? "") : "",
    error: "",
  }));

  useEffect(() => {
    if (!sourceKind || !sourceId || !assetId || !isTauri()) {
      setState({ key: cacheKey, url: "", error: "" });
      return;
    }
    const cached = assetUrlCache.get(cacheKey);
    if (cached) {
      setState({ key: cacheKey, url: cached, error: "" });
      return;
    }
    let active = true;
    setState({ key: cacheKey, url: "", error: "" });
    void fetchAssetObjectUrl(sourceKind, sourceId, assetId, mimeType)
      .then((objectUrl) => {
        if (active) setState({ key: cacheKey, url: objectUrl, error: "" });
      })
      .catch((cause) => {
        if (active) {
          setState({
            key: cacheKey,
            url: "",
            error: cause instanceof Error ? cause.message : String(cause),
          });
        }
      });
    return () => {
      active = false;
    };
  }, [cacheKey, sourceKind, sourceId, assetId, mimeType]);

  if (state.key !== cacheKey) {
    return { url: cacheKey ? (assetUrlCache.get(cacheKey) ?? "") : "", error: "" };
  }
  return { url: state.url, error: state.error };
}

export function MediaThumb({
  source,
  asset,
  className = "",
  controls = false,
}: {
  source: AssetSource | null;
  asset: ContentAsset | null;
  className?: string;
  controls?: boolean;
}) {
  const { url, error } = useAssetObjectUrl(source, asset);
  if (!asset) {
    return (
      <div className={`grid place-items-center bg-subtle text-ink-faint ${className}`}>
        <ImageIcon size={18} />
      </div>
    );
  }
  if (error) {
    return (
      <div
        className={`grid place-items-center border border-line bg-subtle p-2 text-center text-xs text-err ${className}`}
      >
        素材读取失败
      </div>
    );
  }
  if (!url) {
    return (
      <div className={`grid place-items-center bg-subtle text-ink-faint ${className}`}>
        {asset.kind === "video" ? <Video size={18} /> : <ImageIcon size={18} />}
      </div>
    );
  }
  if (asset.kind === "video") {
    return <video src={url} controls={controls} className={`bg-black object-cover ${className}`} />;
  }
  return (
    <img
      src={url}
      alt={asset.caption || asset.originalName}
      className={`object-cover ${className}`}
    />
  );
}
