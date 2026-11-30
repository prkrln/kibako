import { useRef, type ChangeEvent } from 'react';
import { Check, Download, Plus, Settings, Upload } from 'lucide-react';

interface EditToolbarProps {
  onAddWidget: () => void;
  onOpenSettings: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onDone: () => void;
  statusMessage?: string | null;
}

export function EditToolbar({
  onAddWidget,
  onOpenSettings,
  onExportJson,
  onImportJson,
  onDone,
  statusMessage,
}: EditToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportJson(file);
    }
    e.target.value = '';
  };

  return (
    <div className="edit-toolbar-wrap">
      {statusMessage && <div className="edit-status-pill">{statusMessage}</div>}
      <div className="edit-toolbar" role="toolbar" aria-label="Dashboard Edit Mode">
        <button type="button" className="toolbar-btn" onClick={onAddWidget}>
          <Plus size={14} strokeWidth={1.6} />
          <span>Add Widget</span>
        </button>

        <button type="button" className="toolbar-btn" onClick={onOpenSettings}>
          <Settings size={14} strokeWidth={1.6} />
          <span>Global Settings</span>
        </button>

        <div className="toolbar-divider" />

        <button type="button" className="toolbar-btn" onClick={onExportJson}>
          <Download size={14} strokeWidth={1.6} />
          <span>Export JSON</span>
        </button>

        <button
          type="button"
          className="toolbar-btn"
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={14} strokeWidth={1.6} />
          <span>Import JSON</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          onChange={handleFileChange}
        />

        <div className="toolbar-divider" />

        <button type="button" className="toolbar-btn is-primary" onClick={onDone}>
          <Check size={14} strokeWidth={1.7} />
          <span>Done (Esc)</span>
        </button>
      </div>
    </div>
  );
}
