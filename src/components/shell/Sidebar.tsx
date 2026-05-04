import { useEffect, useMemo, useRef, useState } from "react";
import { Search, Settings as SettingsIcon, ListMusic, Plus, Trash2, Pencil } from "lucide-react";
import type { Tracklist } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Artwork } from "@/components/ui/Artwork";
import type { View } from "./Topbar";

export function Sidebar({
  tracklists,
  selectedId,
  onSelect,
  onCreate,
  onView,
  view,
  onRename,
  onDelete,
}: {
  tracklists: Tracklist[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onView: (v: View) => void;
  view: View;
  onRename?: (id: string, name: string) => void;
  onDelete?: (id: string) => void;
}) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return tracklists;
    return tracklists.filter((tl) => tl.name.toLowerCase().includes(needle));
  }, [tracklists, q]);

  return (
    <aside className="w-[220px] shrink-0 border-r border-line-subtle bg-bg-subtle flex flex-col">
      <div className="px-3 pt-3 pb-2">
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-text-faint" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter playlists"
            className="w-full h-7 pl-6 pr-9 rounded-md bg-surface-raised border border-line text-sm placeholder:text-text-faint focus-ring"
          />
          <kbd className="absolute right-2 top-1/2 -translate-y-1/2 text-2xs font-mono text-text-faint">⌘K</kbd>
        </div>
      </div>

      <div className="px-3 py-1 flex items-center justify-between">
        <span className="text-2xs tracking-widest uppercase text-text-faint">
          Playlists · {tracklists.length}
        </span>
        <button
          onClick={onCreate}
          className="text-text-faint hover:text-text rounded p-0.5 focus-ring"
          aria-label="New tracklist"
        >
          <Plus className="h-3 w-3" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto sdl-scroll px-2 pb-2">
        {tracklists.length === 0 ? (
          <SidebarEmpty onCreate={onCreate} />
        ) : filtered.length === 0 ? (
          <div className="px-3 py-8 text-center text-2xs text-text-faint">
            No matching playlists
          </div>
        ) : (
          filtered.map((tl) => (
            <SidebarItem
              key={tl.id}
              tracklist={tl}
              active={tl.id === selectedId && view === "library"}
              onClick={() => {
                onSelect(tl.id);
                onView("library");
              }}
              onRename={onRename ? (name) => onRename(tl.id, name) : undefined}
              onDelete={onDelete ? () => onDelete(tl.id) : undefined}
            />
          ))
        )}
      </div>

      <div className="border-t border-line-subtle px-2 py-2 space-y-0.5">
        <FooterLink
          active={view === "export"}
          onClick={() => onView("export")}
          icon={ListMusic}
          label="Rekordbox export"
        />
        <FooterLink
          active={view === "settings"}
          onClick={() => onView("settings")}
          icon={SettingsIcon}
          label="Settings"
        />
      </div>
    </aside>
  );
}

function FooterLink({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-2 px-2 h-7 rounded-md text-sm transition-colors focus-ring",
        active
          ? "bg-surface-raised text-text"
          : "text-text-muted hover:text-text hover:bg-surface-raised/50"
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{label}</span>
    </button>
  );
}

function SidebarItem({
  tracklist,
  active,
  onClick,
  onRename,
  onDelete,
}: {
  tracklist: Tracklist;
  active: boolean;
  onClick: () => void;
  onRename?: (name: string) => void;
  onDelete?: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(tracklist.name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  const commit = () => {
    if (draft.trim() && draft !== tracklist.name) onRename?.(draft);
    else setDraft(tracklist.name);
    setEditing(false);
  };

  return (
    <div
      onClick={() => !editing && onClick()}
      onDoubleClick={() => onRename && setEditing(true)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => !editing && (e.key === "Enter" || e.key === " ") && onClick()}
      className={cn(
        "group relative flex items-center gap-2.5 rounded-md px-2 py-1.5 cursor-pointer transition-colors focus-ring my-0.5",
        active
          ? "bg-surface-raised text-text"
          : "text-text-muted hover:bg-surface-raised/50 hover:text-text"
      )}
    >
      {active && (
        <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-0.5 rounded-r bg-accent" />
      )}
      <Artwork seed={tracklist.id} size={28} rounded="rounded" />
      <div className="flex-1 min-w-0">
        {editing ? (
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
              if (e.key === "Escape") {
                setDraft(tracklist.name);
                setEditing(false);
              }
            }}
            className="w-full bg-bg-subtle border border-accent/40 rounded px-1.5 py-0.5 text-sm text-text focus-ring"
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <div className="text-sm font-medium truncate leading-tight">{tracklist.name}</div>
        )}
        <div className="text-2xs tracking-widest uppercase text-text-faint mt-0.5">
          {tracklist.tracks.length} tracks
        </div>
      </div>
      {!editing && (
        <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 absolute right-1 top-1.5 bg-bg-subtle rounded">
          {onRename && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setEditing(true);
              }}
              className="p-1 rounded text-text-faint hover:text-text hover:bg-surface-raised"
              aria-label="Rename"
              title="Rename"
            >
              <Pencil className="h-2.5 w-2.5" />
            </button>
          )}
          {onDelete && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (confirm(`Delete "${tracklist.name}"? This can't be undone.`)) onDelete();
              }}
              className="p-1 rounded text-text-faint hover:text-danger hover:bg-danger-bg"
              aria-label="Delete"
              title="Delete"
            >
              <Trash2 className="h-2.5 w-2.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function SidebarEmpty({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="px-3 py-6 text-center">
      <p className="text-2xs text-text-faint mb-2">No tracklists yet</p>
      <button
        onClick={onCreate}
        className="inline-flex items-center gap-1 text-2xs text-accent hover:underline focus-ring rounded"
      >
        <Plus className="h-3 w-3" />
        New tracklist
      </button>
    </div>
  );
}
