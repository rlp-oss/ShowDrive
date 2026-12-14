import React from 'react';
import { RackColumnMenu, RackColumnMenuProps } from './RackColumnMenu';

export interface RackSideMenuProps extends Omit<RackColumnMenuProps, 'onReorderModules' | 'onAddModule' | 'onRemoveModule'> {
  isOpen: boolean;
  onToggleModule?: (moduleId: RackColumnMenuProps['mountedModuleIds'][number]) => void;
  onReorderModules?: (newOrder: RackColumnMenuProps['mountedModuleIds']) => void;
  onAddModule?: (moduleId: RackColumnMenuProps['mountedModuleIds'][number], targetIndex?: number) => void;
  onRemoveModule?: (moduleId: RackColumnMenuProps['mountedModuleIds'][number]) => void;
}

export const RackSideMenu: React.FC<RackSideMenuProps> = ({
  isOpen,
  onClose,
  activePreset,
  mountedModuleIds,
  activeModuleId,
  onSelectModule,
  onToggleModule,
  onReorderModules,
  onAddModule,
  onRemoveModule,
  onSelectPreset,
  onMountAll,
  onClearRack,
}) => {
  if (!isOpen) return null;

  const handleReorder = (newOrder: typeof mountedModuleIds) => {
    if (onReorderModules) {
      onReorderModules(newOrder);
    }
  };

  const handleAdd = (moduleId: typeof mountedModuleIds[number], targetIndex?: number) => {
    if (onAddModule) {
      onAddModule(moduleId, targetIndex);
    } else if (onToggleModule) {
      onToggleModule(moduleId);
    }
  };

  const handleRemove = (moduleId: typeof mountedModuleIds[number]) => {
    if (onRemoveModule) {
      onRemoveModule(moduleId);
    } else if (onToggleModule) {
      onToggleModule(moduleId);
    }
  };

  return (
    <RackColumnMenu
      isDocked={false}
      onClose={onClose}
      activePreset={activePreset}
      mountedModuleIds={mountedModuleIds}
      activeModuleId={activeModuleId}
      onSelectModule={onSelectModule}
      onReorderModules={handleReorder}
      onAddModule={handleAdd}
      onRemoveModule={handleRemove}
      onSelectPreset={onSelectPreset}
      onMountAll={onMountAll}
      onClearRack={onClearRack}
    />
  );
};
