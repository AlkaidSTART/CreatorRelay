import { expect, it, vi } from "vitest";
import { createOperationsStore } from "./operationsStore";
import { useStudioStore } from "./studioStore";

vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => false }));

it("keeps the saved draft snapshot and rejects a different account in browser preview", async () => {
  const target = {
    platformId: "xhs",
    platformName: "小红书",
    accountId: "a",
    accountAlias: "测试",
  };
  const image = {
    id: "2",
    kind: "image" as const,
    file: "2.png",
    originalName: "2.png",
    mimeType: "image/png",
    byteSize: 5,
    caption: "封面",
    order: 0,
  };
  const current = {
    schemaVersion: 1,
    id: "master",
    kind: "imageText" as const,
    title: "主稿",
    summary: "",
    body: "原文",
    tags: [],
    media: [],
    createdAt: "",
    updatedAt: "",
    path: "",
    contentHash: "h",
    contentVersion: "v1",
  };
  const draft = {
    ...target,
    id: "draft",
    contentId: current.id,
    title: "平台稿",
    body: "改写",
    summary: "",
    tags: ["测试"],
    media: [image],
    cover: image,
    sourceVersion: "v1",
    generatedAt: "",
    updatedAt: "",
    manuallyEdited: true,
    hash: "v2",
    sourceChanged: false,
  };
  const previous = useStudioStore.getState();
  try {
    useStudioStore.setState({ current, drafts: [draft] });
    const store = createOperationsStore();
    const input = { sourceType: "platformDraft" as const, sourceId: draft.id, targets: [target] };
    const [task] = await store.getState().createTasks(input);
    image.caption = "已变更";
    expect(task).toMatchObject({
      title: "平台稿",
      body: "改写",
      contentKind: "imageText",
      contentVersion: "v2",
      contentId: "master",
      tags: ["测试"],
      cover: { caption: "封面" },
      media: [{ caption: "封面" }],
    });
    expect(
      await store.getState().createTasks({ ...input, targets: [{ ...target, accountId: "b" }] }),
    ).toEqual([]);
  } finally {
    useStudioStore.setState(previous, true);
  }
});
