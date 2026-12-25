import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useDraggable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { Box, ButtonBase, Stack, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import CreateNewFolderOutlinedIcon from '@mui/icons-material/CreateNewFolderOutlined'
import DragIndicatorRoundedIcon from '@mui/icons-material/DragIndicatorRounded'
import { Suspense, memo, useCallback, useMemo, useState } from 'react'

import {
  DEFAULT_GROUP_ID,
  TickerGroup,
  groupIdOf,
  orderedGroupIds,
  useWatchlistStore,
} from '../store/useWatchlistStore'
import { lazyPage } from '../utils/lazyPage'
import { useMessages } from '../i18n'

import OkxGroupSection from './OkxGroupSection'
import OkxTickerCard from './OkxTickerCard'
import SymbolAvatar from './SymbolAvatar'

const AddTickerDialog = lazyPage(() => import('./AddTickerDialog'))
const OkxGroupDialog = lazyPage(() => import('./OkxGroupDialog'))

const OkxDraggableGridItem = memo(function OkxDraggableGridItem({
  instId,
  sortIndex,
}: {
  instId: string
  sortIndex: number
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: instId,
  })

  return (
    <Box
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      sx={{
        order: sortIndex,
        minWidth: 0,
        height: '100%',
        contain: 'layout',
        opacity: isDragging ? 0.35 : 1,
        transition: 'opacity 150ms ease',
        cursor: isDragging ? 'grabbing' : undefined,
      }}
    >
      <OkxTickerCard instId={instId} />
    </Box>
  )
})

function DragCardPreview({ instId }: { instId: string }) {
  const symbol = instId.split('-')[0]
  return (
    <Stack
      direction="row"
      sx={(theme) => ({
        alignItems: 'center',
        gap: 1,
        px: 1.75,
        py: 1,
        borderRadius: '12px',
        backgroundColor: theme.vars.palette.background.paper,
        border: `1px solid ${theme.vars.palette.primary.main}`,
        boxShadow: theme.vars.palette.surface.shadow,
        pointerEvents: 'none',
      })}
    >
      <DragIndicatorRoundedIcon
        sx={{ fontSize: 16, color: 'text.secondary' }}
      />
      <SymbolAvatar instId={instId} size={22} />
      <Typography sx={{ fontSize: 15, fontWeight: 600 }}>{symbol}</Typography>
    </Stack>
  )
}

/**
 * Grouped watchlist board with drag-and-drop between sections. Loaded lazily
 * only when the user has custom groups so flat boards avoid bundling
 * `@dnd-kit/core` and per-card `useDraggable` hooks.
 */
function OkxGroupedBoard({
  instIds,
  compact,
  filtering = false,
  sortIndexByInstId,
}: {
  instIds: string[]
  compact: boolean
  filtering?: boolean
  sortIndexByInstId: Map<string, number>
}) {
  const groups = useWatchlistStore((state) => state.groups)
  const groupOrder = useWatchlistStore((state) => state.groupOrder)
  const defaultGroupCollapsed = useWatchlistStore(
    (state) => state.defaultGroupCollapsed,
  )
  const symbolGroup = useWatchlistStore((state) => state.symbolGroup)
  const addGroup = useWatchlistStore((state) => state.addGroup)
  const renameGroup = useWatchlistStore((state) => state.renameGroup)
  const deleteGroup = useWatchlistStore((state) => state.deleteGroup)
  const moveGroup = useWatchlistStore((state) => state.moveGroup)
  const toggleGroupCollapsed = useWatchlistStore(
    (state) => state.toggleGroupCollapsed,
  )
  const setSymbolGroup = useWatchlistStore((state) => state.setSymbolGroup)
  const t = useMessages()

  const [activeDragId, setActiveDragId] = useState<string | null>(null)
  const [addTargetGroupId, setAddTargetGroupId] = useState<string | null>(null)
  const [newGroupOpen, setNewGroupOpen] = useState(false)
  const [renamingGroup, setRenamingGroup] = useState<TickerGroup | null>(null)

  // Distance threshold on mouse keeps single-clicks and double-click-to-pin
  // crisp; delay on touch keeps normal vertical scrolling unblocked on phones.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 300, tolerance: 8 },
    }),
  )

  const instIdsByGroup = useMemo(() => {
    const map = new Map<string, string[]>()
    map.set(DEFAULT_GROUP_ID, [])
    for (const group of groups) {
      map.set(group.id, [])
    }
    for (const instId of instIds) {
      const gid = groupIdOf(instId, groups, symbolGroup)
      const bucket = map.get(gid)
      if (bucket) bucket.push(instId)
    }
    return map
  }, [groups, instIds, symbolGroup])

  const groupById = useMemo(
    () => new Map(groups.map((group) => [group.id, group])),
    [groups],
  )

  const activeDragGroupId = activeDragId
    ? groupIdOf(activeDragId, groups, symbolGroup)
    : null

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveDragId(String(event.active.id))
  }, [])

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      setActiveDragId(null)
      if (!event.over) return
      const instId = String(event.active.id)
      const targetGroupId = String(event.over.id)
      setSymbolGroup(instId, targetGroupId)
    },
    [setSymbolGroup],
  )

  const handleDragCancel = useCallback(() => {
    setActiveDragId(null)
  }, [])

  const handleAddTicker = useCallback((sectionId: string) => {
    setAddTargetGroupId(sectionId)
  }, [])

  const handleRenameRequest = useCallback(
    (sectionId: string) => {
      const target = groupById.get(sectionId)
      if (target) setRenamingGroup(target)
    },
    [groupById],
  )

  const closeAddDialog = useCallback(() => setAddTargetGroupId(null), [])
  const closeNewGroupDialog = useCallback(() => setNewGroupOpen(false), [])
  const closeRenameDialog = useCallback(() => setRenamingGroup(null), [])

  const defaultInstIds = instIdsByGroup.get(DEFAULT_GROUP_ID) ?? []
  const showDefaultSection =
    defaultInstIds.length > 0 ||
    (activeDragId !== null && activeDragGroupId !== DEFAULT_GROUP_ID)

  const visibleSectionIds = orderedGroupIds(groups, groupOrder).filter(
    (gid) => {
      if (filtering) return (instIdsByGroup.get(gid)?.length ?? 0) > 0
      return gid !== DEFAULT_GROUP_ID || showDefaultSection
    },
  )

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <Stack sx={{ gap: 3 }}>
          {visibleSectionIds.map((sectionId, index) => {
            const isDefault = sectionId === DEFAULT_GROUP_ID
            const group = isDefault ? undefined : groupById.get(sectionId)
            if (!isDefault && !group) return null
            const sectionInstIds = instIdsByGroup.get(sectionId) ?? []
            const sectionName = isDefault ? t.groups.defaultName : group!.name
            const collapsed = isDefault
              ? defaultGroupCollapsed
              : Boolean(group!.collapsed)

            return (
              <OkxGroupSection
                key={sectionId}
                groupId={sectionId}
                name={sectionName}
                instIds={sectionInstIds}
                collapsed={collapsed}
                compact={compact}
                canMoveUp={index > 0}
                canMoveDown={index < visibleSectionIds.length - 1}
                isDraggingFromOtherGroup={
                  activeDragId !== null && activeDragGroupId !== sectionId
                }
                onToggleCollapse={toggleGroupCollapsed}
                onAddTicker={handleAddTicker}
                onRename={isDefault ? undefined : handleRenameRequest}
                onMove={moveGroup}
                onDelete={isDefault ? undefined : deleteGroup}
              >
                {sectionInstIds.map((instId) => (
                  <OkxDraggableGridItem
                    key={instId}
                    instId={instId}
                    sortIndex={sortIndexByInstId.get(instId) ?? 0}
                  />
                ))}
              </OkxGroupSection>
            )
          })}

          <Stack direction="row" sx={{ gap: 1.5, flexWrap: 'wrap' }}>
            <ButtonBase
              onClick={() => setAddTargetGroupId(DEFAULT_GROUP_ID)}
              sx={(theme) => ({
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.75,
                px: 2,
                py: 1,
                borderRadius: '12px',
                fontSize: 13,
                fontWeight: 600,
                color: theme.vars.palette.text.secondary,
                border: `1px dashed ${theme.vars.palette.surface.border}`,
                transition: 'color 0.2s ease-out, border-color 0.2s ease-out',
                '&:hover': {
                  color: theme.vars.palette.text.primary,
                  borderColor: theme.vars.palette.surface.marker,
                },
              })}
            >
              <AddIcon sx={{ fontSize: 18 }} />
              {t.addTicker.action}
            </ButtonBase>

            <ButtonBase
              onClick={() => setNewGroupOpen(true)}
              sx={(theme) => ({
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.75,
                px: 2,
                py: 1,
                borderRadius: '12px',
                fontSize: 13,
                fontWeight: 600,
                color: theme.vars.palette.text.secondary,
                border: `1px dashed ${theme.vars.palette.surface.border}`,
                transition: 'color 0.2s ease-out, border-color 0.2s ease-out',
                '&:hover': {
                  color: theme.vars.palette.text.primary,
                  borderColor: theme.vars.palette.surface.marker,
                },
              })}
            >
              <CreateNewFolderOutlinedIcon sx={{ fontSize: 17 }} />
              {t.groups.newGroup}
            </ButtonBase>
          </Stack>
        </Stack>

        <DragOverlay dropAnimation={null}>
          {activeDragId ? <DragCardPreview instId={activeDragId} /> : null}
        </DragOverlay>
      </DndContext>

      {addTargetGroupId !== null && (
        <Suspense fallback={null}>
          <AddTickerDialog
            open
            defaultGroupId={addTargetGroupId}
            onClose={closeAddDialog}
          />
        </Suspense>
      )}

      {newGroupOpen && (
        <Suspense fallback={null}>
          <OkxGroupDialog
            open
            title={t.groups.newGroup}
            submitLabel={t.common.add}
            onClose={closeNewGroupDialog}
            onSubmit={addGroup}
          />
        </Suspense>
      )}

      {renamingGroup !== null && (
        <Suspense fallback={null}>
          <OkxGroupDialog
            open
            title={t.groups.renameGroup}
            initialName={renamingGroup.name}
            submitLabel={t.groups.save}
            onClose={closeRenameDialog}
            onSubmit={(name) => renameGroup(renamingGroup.id, name)}
          />
        </Suspense>
      )}
    </>
  )
}

export default memo(OkxGroupedBoard)
