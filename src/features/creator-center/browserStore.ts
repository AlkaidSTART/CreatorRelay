import { create } from "zustand";
export type Tab = {
  id: string;
  accountId: string;
  alias: string;
  platformId: string;
  title: string;
  origin: string;
};

export type View = { generation: string; preferred: string; tabs?: Tab[]; current?: string };
// Keep the target across route changes, but discard pixel data as soon as the user leaves.
export const useBrowser = create<{
  selected: string;
  generation: string;
  view: View | null;
  error: string;
  picker: boolean;
}>(() => ({
  selected: "",
  generation: "",
  view: null,
  error: "",
  picker: false,
}));
export const setError = (error: string) => useBrowser.setState({ error });
