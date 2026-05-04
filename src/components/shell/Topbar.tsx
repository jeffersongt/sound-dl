import { ChevronRight, FileUp } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";

export type View = "library" | "export" | "settings";

export function Topbar({
  breadcrumb,
  onImport,
}: {
  breadcrumb?: string;
  onImport: () => void;
}) {
  return (
    <header className="h-9 shrink-0 border-b border-line-subtle bg-bg flex items-center pl-3 pr-2 gap-2 select-none">
      <div className="flex items-center gap-1.5">
        <Logo className="h-4 w-4 text-accent" />
        <span className="text-sm font-medium text-text">sounddl</span>
      </div>

      {breadcrumb && (
        <>
          <ChevronRight className="h-3 w-3 text-text-faint" />
          <span className="text-sm text-text-muted truncate">{breadcrumb}</span>
        </>
      )}

      <div className="ml-auto flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onImport}>
          <FileUp className="h-3 w-3" />
          Import tracklist
        </Button>
      </div>
    </header>
  );
}
