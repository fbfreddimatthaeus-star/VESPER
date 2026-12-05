import { useEffect, useState, type FormEvent } from "react";
import { X, Folder, GitBranch, FolderUp } from "lucide-react";
import { isTauriRuntime, tauriInvoke } from "../hooks/useVesper";
import type { ProjectGitInfo } from "../types/vesper";

interface NewProjectModalProps {
  open: boolean;
  defaultFolder: string;
  onClose: () => void;
  onCreate: (name: string, folderPath: string) => void;
}

export function NewProjectModal({
  open,
  defaultFolder,
  onClose,
  onCreate,
}: NewProjectModalProps) {
  const [name, setName] = useState("");
  const [folderPath, setFolderPath] = useState(defaultFolder);
  const [subdirs, setSubdirs] = useState<string[]>([]);
  const [gitInfo, setGitInfo] = useState<ProjectGitInfo | null>(null);

  useEffect(() => {
    if (!open) return;
    setFolderPath(defaultFolder);
    setName("");
  }, [open, defaultFolder]);

  useEffect(() => {
    if (!open || !isTauriRuntime() || !folderPath) return;
    tauriInvoke<string[]>("list_subdirectories", { path: folderPath })
      .then(setSubdirs)
      .catch(() => setSubdirs([]));
    tauriInvoke<ProjectGitInfo>("get_project_git_info", { folderPath })
      .then(setGitInfo)
      .catch(() => setGitInfo(null));
  }, [open, folderPath]);

  if (!open) return null;

  const goParent = () => {
    const normalized = folderPath.replace(/[/\\]+$/, "");
    const idx = Math.max(normalized.lastIndexOf("/"), normalized.lastIndexOf("\\"));
    if (idx > 0) {
      setFolderPath(normalized.slice(0, idx));
    } else if (idx === 0) {
      setFolderPath("/");
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const inferredName =
      name.trim() ||
      folderPath.split(/[/\\]/).filter(Boolean).pop() ||
      "Neues Projekt";
    onCreate(inferredName, folderPath.trim() || ".");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-xl bg-[#151822] border border-[#222736] shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="px-4 py-3 border-b border-[#222736] bg-[#0B0D12] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#E8EAED]">
            Projekt mit Ordner verknüpfen
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-[#7D8597] hover:text-[#E8EAED]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <div>
            <label className="block text-[11px] text-[#7D8597] mb-1">
              Projektname
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="z. B. Mein App-Projekt"
              className="w-full bg-[#10131A] border border-[#222736] rounded-md px-3 py-1.5 text-xs text-[#E8EAED] focus:outline-none focus:border-[#38BDF8]/50"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] text-[#7D8597]">
                Lokaler Projektordner
              </label>
              {gitInfo?.is_git_repo && gitInfo.branch && (
                <span className="flex items-center gap-1 text-[10px] font-mono text-[#10B981]">
                  <GitBranch className="w-3 h-3" /> Git ({gitInfo.branch})
                </span>
              )}
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={folderPath}
                onChange={(e) => setFolderPath(e.target.value)}
                className="flex-1 bg-[#10131A] border border-[#222736] rounded-md px-3 py-1.5 text-xs font-mono text-[#E8EAED] focus:outline-none focus:border-[#38BDF8]/50"
              />
              <button
                type="button"
                onClick={goParent}
                title="Übergeordneter Ordner"
                className="px-2.5 rounded-md bg-[#1B202E] border border-[#222736] text-[#7D8597] hover:text-[#E8EAED]"
              >
                <FolderUp className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {subdirs.length > 0 && (
            <div className="max-h-40 overflow-y-auto rounded-md border border-[#222736] bg-[#10131A] p-1.5 space-y-0.5">
              {subdirs.slice(0, 40).map((dir) => {
                const label = dir.split(/[/\\]/).filter(Boolean).pop() ?? dir;
                return (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => setFolderPath(dir)}
                    className="w-full flex items-center gap-2 px-2 py-1 rounded text-left text-xs text-[#E8EAED] hover:bg-[#1B202E]"
                  >
                    <Folder className="w-3.5 h-3.5 text-[#7D8597] shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-[#222736] bg-[#0B0D12] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-md bg-[#151822] border border-[#222736] text-xs text-[#E8EAED]"
          >
            Abbrechen
          </button>
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-md bg-[#38BDF8]/20 border border-[#38BDF8]/40 text-xs font-medium text-[#38BDF8] hover:bg-[#38BDF8]/30"
          >
            Projekt anlegen
          </button>
        </div>
      </form>
    </div>
  );
}
