import { useEffect, useMemo, useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ContentAsset } from "../../../types/content";
import { type AssetSource, fetchAssetObjectUrl } from "./MediaAsset";

export function MarkdownPreview({
  markdown,
  source,
  assets,
}: {
  markdown: string;
  source: AssetSource | null;
  assets: ContentAsset[];
}) {
  const sourceKind = source?.kind ?? null;
  const sourceId = source ? (source.kind === "content" ? source.packageId : source.draftId) : null;
  const imageAssetsKey = useMemo(
    () =>
      assets
        .filter((asset) => asset.kind === "image")
        .map((asset) => `${asset.id}:${asset.mimeType}`)
        .join("|"),
    [assets],
  );
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!sourceKind || !sourceId || !isTauri() || !imageAssetsKey) {
      setUrls({});
      return;
    }
    let active = true;
    const entries = imageAssetsKey.split("|").map((item) => {
      const separator = item.indexOf(":");
      return {
        id: separator === -1 ? item : item.slice(0, separator),
        mimeType: separator === -1 ? "" : item.slice(separator + 1),
      };
    });
    void Promise.all(
      entries.map(async (asset) => {
        const url = await fetchAssetObjectUrl(sourceKind, sourceId, asset.id, asset.mimeType);
        return [asset.id, url] as const;
      }),
    )
      .then((resolved) => {
        if (active) setUrls(Object.fromEntries(resolved));
      })
      .catch(() => {
        if (active) setUrls({});
      });
    return () => {
      active = false;
    };
  }, [sourceKind, sourceId, imageAssetsKey]);

  const rendered = markdown.replace(/asset:([a-zA-Z0-9-]+)/gu, (match, assetId: string) => {
    return urls[assetId] ?? match;
  });

  return (
    <article className="studio-markdown-preview pb-12">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          img: ({ src, alt }) =>
            src?.startsWith("blob:") ? (
              <img
                src={src}
                alt={alt ?? ""}
                className="my-4 max-h-[520px] w-full border border-line object-contain"
              />
            ) : (
              <span className="my-2 block border border-line bg-subtle px-3 py-2 text-xs text-ink-muted">
                内联素材待载入：{alt || "图片"}
              </span>
            ),
        }}
      >
        {rendered}
      </ReactMarkdown>
    </article>
  );
}
