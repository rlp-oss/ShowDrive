import React, { useState, useCallback, useEffect } from 'react';
import {
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen,
  HardDrive,
  Cloud,
  Youtube,
  Radio,
  Headphones,
  Layers,
  Plus,
  FolderPlus,
  GripVertical,
  ChevronsDownUp,
  ChevronsUpDown,
} from 'lucide-react';
import { MediaDatabaseFolderTree, MediaFolderNode, MediaSourceType } from '../types';
import { AUTOMIX_DRAG_MIME, AutoMixDragPayload } from './AutoMixPlaylistWindow';

interface LibraryFolderTreeMenuProps {
  trees: MediaDatabaseFolderTree[];
  totalVaultCount: number;
  selectedDbId: string;
  selectedFolderPrefix: string | null;
  onSelectFolder: (databaseId: string, folderPrefix: string | null) => void;
  onAddFolderToAutoMix: (databaseId: string, folderPrefix: string | null, folderLabel: string) => void;
  onDragPayloadStart?: (payload: AutoMixDragPayload) => void;
  onConnectFolder?: () => void;
  libraryReadOnly?: boolean;
  loading?: boolean;
}

function getSourceIcon(source: MediaSourceType) {
  switch (source) {
    case 'gdrive':
    case 'url':
      return <Cloud className="w-3.5 h-3.5 text-blue-400 shrink-0" />;
    case 'youtube':
      return <Youtube className="w-3.5 h-3.5 text-rose-400 shrink-0" />;
    case 'spotify':
      return <Headphones className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    case 'karafun':
      return <Radio className="w-3.5 h-3.5 text-cyan-400 shrink-0" />;
    default:
      return <HardDrive className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
  }
}

function collectAllExpandableKeys(trees: MediaDatabaseFolderTree[]): string[] {
  const keys: string[] = [];
  const walk = (dbId: string, nodes: MediaFolderNode[]) => {
    for (const node of nodes) {
      if (node.children.length > 0) {
        keys.push(`${dbId}::${node.path}`);
        walk(dbId, node.children);
      }
    }
  };
  for (const db of trees) {
    if (db.children.length > 0) {
      keys.push(`db::${db.databaseId}`);
      walk(db.databaseId, db.children);
    }
  }
  return keys;
}

export const LibraryFolderTreeMenu: React.FC<LibraryFolderTreeMenuProps> = ({
  trees,
  totalVaultCount,
  selectedDbId,
  selectedFolderPrefix,
  onSelectFolder,
  onAddFolderToAutoMix,
  onDragPayloadStart,
  onConnectFolder,
  libraryReadOnly = false,
  loading = false,
}) => {
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    trees.forEach((db) => {
      if (db.children.length > 0) initial.add(`db::${db.databaseId}`);
    });
    return initial;
  });

  // Auto-expand newly appearing databases on initial load
  useEffect(() => {
    if (trees.length === 0) return;
    setExpandedKeys((prev) => {
      if (prev.size > 0) return prev;
      const next = new Set<string>();
      trees.slice(0, 6).forEach((db) => {
        if (db.children.length > 0) next.add(`db::${db.databaseId}`);
      });
      return next;
    });
  }, [trees]);

  const toggleExpand = useCallback((key: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const allExpandableKeys = collectAllExpandableKeys(trees);
  const allExpanded = allExpandableKeys.length > 0 && allExpandableKeys.every((k) => expandedKeys.has(k));

  const handleToggleExpandAll = () => {
    if (allExpanded) {
      setExpandedKeys(new Set());
    } else {
      setExpandedKeys(new Set(allExpandableKeys));
    }
  };

  const startFolderDrag = (
    e: React.DragEvent,
    databaseId: string,
    folderPrefix: string | null,
    label: string,
    trackCount: number
  ) => {
    e.stopPropagation();
    const payload: AutoMixDragPayload = {
      kind: 'folder',
      databaseId,
      folderPrefix,
      label,
      trackCount,
    };
    e.dataTransfer.setData(AUTOMIX_DRAG_MIME, JSON.stringify(payload));
    e.dataTransfer.setData('text/plain', label);
    e.dataTransfer.effectAllowed = 'copy';
    onDragPayloadStart?.(payload);
  };

  const renderFolderNode = (dbId: string, node: MediaFolderNode, depth: number) => {
    const nodeKey = `${dbId}::${node.path}`;
    const hasChildren = node.children.length > 0;
    const isExpanded = expandedKeys.has(nodeKey);
    const isSelected = selectedDbId === dbId && selectedFolderPrefix === node.path;

    return (
      <div key={nodeKey}>
        <div
          draggable
          onDragStart={(e) => startFolderDrag(e, dbId, node.path, node.name, node.trackCount)}
          onClick={() => onSelectFolder(dbId, node.path)}
          style={{ paddingLeft: `${Math.min(depth, 6) * 12 + 8}px` }}
          className={`group flex items-center justify-between gap-1.5 pr-1.5 py-1.5 rounded-lg text-xs cursor-pointer select-none transition ${
            isSelected
              ? 'bg-neutral-800 text-white font-semibold'
              : 'text-neutral-300 hover:bg-neutral-900 hover:text-white'
          }`}
          title={`${node.path} (${node.trackCount.toLocaleString()} tracks) — Drag into AutoMix or click to filter`}
        >
          <div className="flex items-center gap-1 min-w-0 flex-1">
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => toggleExpand(nodeKey, e)}
                className="w-4 h-4 flex items-center justify-center text-neutral-500 hover:text-white shrink-0 cursor-pointer"
                aria-label={isExpanded ? `Collapse ${node.name}` : `Expand ${node.name}`}
              >
                {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              </button>
            ) : (
              <span className="w-4 h-4 shrink-0" />
            )}

            {isSelected || isExpanded ? (
              <FolderOpen className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            ) : (
              <Folder className="w-3.5 h-3.5 text-neutral-500 group-hover:text-cyan-400 shrink-0" />
            )}

            <span className="truncate">{node.name}</span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <span className="font-mono tabular-nums text-[10px] text-neutral-500 group-hover:text-neutral-400">
              {node.trackCount.toLocaleString()}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onAddFolderToAutoMix(dbId, node.path, node.name);
              }}
              className="opacity-0 group-hover:opacity-100 focus:opacity-100 w-5 h-5 rounded flex items-center justify-center text-neutral-400 hover:text-cyan-300 hover:bg-neutral-800 transition cursor-pointer"
              title={`Add "${node.name}" folder to AutoMix`}
              aria-label={`Add ${node.name} to AutoMix`}
            >
              <Plus className="w-3 h-3" />
            </button>
            <GripVertical className="w-3 h-3 text-neutral-600 opacity-0 group-hover:opacity-100 shrink-0" />
          </div>
        </div>

        {hasChildren && isExpanded && (
          <div className="border-l border-neutral-800/80 ml-3.5">
            {node.children.map((child) => renderFolderNode(dbId, child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      aria-label="Library folder tree"
      className="w-full lg:w-[238px] xl:w-[258px] shrink-0 bg-neutral-950 border border-neutral-800 rounded-xl flex flex-col overflow-hidden"
    >
      {/* Tree Header */}
      <div className="px-2.5 py-2 border-b border-neutral-800 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="text-[11px] font-bold text-neutral-200 tracking-wide uppercase truncate">
            Folder Tree
          </div>
          <div className="text-[10px] text-neutral-500 truncate">
            Drag any folder to AutoMix
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {allExpandableKeys.length > 0 && (
            <button
              type="button"
              onClick={handleToggleExpandAll}
              className="w-6 h-6 rounded-md bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 hover:text-white flex items-center justify-center transition cursor-pointer"
              title={allExpanded ? 'Collapse all folders' : 'Expand all folders'}
              aria-label={allExpanded ? 'Collapse all folders' : 'Expand all folders'}
            >
              {allExpanded ? (
                <ChevronsDownUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronsUpDown className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          {!libraryReadOnly && onConnectFolder && (
            <button
              type="button"
              onClick={onConnectFolder}
              className="w-6 h-6 rounded-md bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-cyan-400 hover:text-cyan-300 flex items-center justify-center transition cursor-pointer"
              title="Connect folder or URL"
              aria-label="Connect folder or URL"
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Tree Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-1.5 space-y-0.5 max-h-[220px] lg:max-h-none">
        {/* All Media Root */}
        <div
          onClick={() => onSelectFolder('all', null)}
          className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs cursor-pointer select-none transition ${
            selectedDbId === 'all' && !selectedFolderPrefix
              ? 'bg-neutral-800 text-white font-semibold'
              : 'text-neutral-300 hover:bg-neutral-900 hover:text-white'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Layers className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="truncate">All Media</span>
          </div>
          <span className="font-mono tabular-nums text-[10px] text-neutral-400 shrink-0">
            {totalVaultCount.toLocaleString()}
          </span>
        </div>

        {/* Connected Databases + Nested Subfolders */}
        {loading && trees.length === 0 ? (
          <div className="px-2 py-4 space-y-2">
            <div className="h-6 rounded bg-neutral-900 animate-pulse" />
            <div className="h-6 rounded bg-neutral-900 animate-pulse w-4/5" />
            <div className="h-6 rounded bg-neutral-900 animate-pulse w-3/5" />
          </div>
        ) : trees.length === 0 ? (
          <div className="px-2.5 py-5 text-center space-y-2">
            <p className="text-[11px] text-neutral-500">No folders connected yet.</p>
            {!libraryReadOnly && onConnectFolder && (
              <button
                type="button"
                onClick={onConnectFolder}
                className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-[11px] font-medium text-cyan-300 whitespace-nowrap cursor-pointer"
              >
                Add Folder
              </button>
            )}
          </div>
        ) : (
          trees.map((db) => {
            const dbKey = `db::${db.databaseId}`;
            const hasChildren = db.children.length > 0;
            const isExpanded = expandedKeys.has(dbKey);
            const isSelected = selectedDbId === db.databaseId && !selectedFolderPrefix;

            return (
              <div key={db.databaseId} className="space-y-0.5">
                <div
                  draggable
                  onDragStart={(e) => startFolderDrag(e, db.databaseId, null, db.name, db.totalTracks)}
                  onClick={() => onSelectFolder(db.databaseId, null)}
                  className={`group flex items-center justify-between gap-1.5 px-1.5 py-1.5 rounded-lg text-xs cursor-pointer select-none transition ${
                    isSelected
                      ? 'bg-neutral-800 text-white font-semibold'
                      : 'text-neutral-200 hover:bg-neutral-900 hover:text-white'
                  }`}
                  title={`${db.name} (${db.totalTracks.toLocaleString()} tracks) — Drag entire folder into AutoMix`}
                >
                  <div className="flex items-center gap-1 min-w-0 flex-1">
                    {hasChildren ? (
                      <button
                        type="button"
                        onClick={(e) => toggleExpand(dbKey, e)}
                        className="w-4 h-4 flex items-center justify-center text-neutral-500 hover:text-white shrink-0 cursor-pointer"
                        aria-label={isExpanded ? `Collapse ${db.name}` : `Expand ${db.name}`}
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>
                    ) : (
                      <span className="w-4 h-4 shrink-0" />
                    )}
                    {getSourceIcon(db.source)}
                    <span className="truncate">{db.name}</span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className="font-mono tabular-nums text-[10px] text-neutral-500 group-hover:text-neutral-400">
                      {db.totalTracks.toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddFolderToAutoMix(db.databaseId, null, db.name);
                      }}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 w-5 h-5 rounded flex items-center justify-center text-neutral-400 hover:text-cyan-300 hover:bg-neutral-800 transition cursor-pointer"
                      title={`Add all tracks in "${db.name}" to AutoMix`}
                      aria-label={`Add ${db.name} to AutoMix`}
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <GripVertical className="w-3 h-3 text-neutral-600 opacity-0 group-hover:opacity-100 shrink-0" />
                  </div>
                </div>

                {hasChildren && isExpanded && (
                  <div className="border-l border-neutral-800/80 ml-3">
                    {db.rootDirectTrackCount > 0 && (
                      <div
                        draggable
                        onDragStart={(e) =>
                          startFolderDrag(e, db.databaseId, '__root__', `${db.name} (Root Files)`, db.rootDirectTrackCount)
                        }
                        onClick={() => onSelectFolder(db.databaseId, '__root__')}
                        className={`group flex items-center justify-between gap-1.5 pl-4 pr-1.5 py-1.5 rounded-lg text-xs cursor-pointer select-none transition ${
                          selectedDbId === db.databaseId && selectedFolderPrefix === '__root__'
                            ? 'bg-neutral-800 text-white font-semibold'
                            : 'text-neutral-400 hover:bg-neutral-900 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Folder className="w-3 h-3 text-neutral-500 shrink-0" />
                          <span className="truncate italic">Root files</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="font-mono tabular-nums text-[10px] text-neutral-500">
                            {db.rootDirectTrackCount.toLocaleString()}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onAddFolderToAutoMix(db.databaseId, '__root__', `${db.name} (Root Files)`);
                            }}
                            className="opacity-0 group-hover:opacity-100 w-5 h-5 rounded flex items-center justify-center text-neutral-400 hover:text-cyan-300 hover:bg-neutral-800 cursor-pointer"
                            title="Add root files to AutoMix"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    )}
                    {db.children.map((node) => renderFolderNode(db.databaseId, node, 1))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
