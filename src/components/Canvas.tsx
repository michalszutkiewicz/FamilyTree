import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useState,
} from 'react';
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  MiniMap,
  ReactFlow,
  getNodesBounds,
  getViewportForBounds,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type OnNodeDrag,
} from '@xyflow/react';
import { toPng } from 'html-to-image';
import { GitBranch, Plus, RotateCcw, Sparkles, Trees } from 'lucide-react';
import type {
  Person,
  Position,
  Relationship,
  RelationshipType,
  TreeSettings,
} from '../types/family';
import { NODE_HEIGHT, NODE_WIDTH } from '../utils/layout';
import { buildOrthogonalFamilyEdges } from '../utils/orthogonalEdges';
import {
  COLOR_TAGS,
  getBackgroundTemplateMeta,
  getCanvasBackgroundColor,
  resolveEdgeStrokeColor,
} from '../utils/styles';
import { FamilyEdge, type FamilyFlowEdge } from './FamilyEdge';
import { PersonNode, type PersonFlowNode, type PersonNodeData } from './PersonNode';
import { computeBackgroundBounds, TreeBackgroundSvg } from './TreeBackgroundSvg';

export interface CanvasHandle {
  focusPerson: (personId: string, sidebarOpen?: boolean) => void;
  fitAll: () => void;
  exportPng: () => Promise<boolean>;
  getMeasuredDimensions: () => Record<string, { width: number; height: number }>;
}

interface CanvasProps {
  people: Person[];
  relationships: Relationship[];
  settings: TreeSettings;
  selectedPersonId: string | null;
  highlightedPersonId: string | null;
  subtreeFilterLabel: string | null;
  totalPeopleCount: number;
  onSelectPerson: (personId: string | null) => void;
  onClearSubtreeFilter: () => void;
  onUpdatePersonPosition: (personId: string, position: Position) => void;
  onConnectRelation: (sourceId: string, targetId: string, type: RelationshipType) => boolean;
  onDeleteRelationships: (relationshipIds: string[]) => void;
  onUpdateMarriageDate: (relationshipId: string, marriageDate?: string) => void;
  onAddFirstPerson: () => void;
  onLoadSample: () => void;
}

const nodeTypes = {
  person: PersonNode,
};

const edgeTypes = {
  family: FamilyEdge,
};

export const Canvas = forwardRef<CanvasHandle, CanvasProps>(function Canvas(
  {
    people,
    relationships,
    settings,
    selectedPersonId,
    highlightedPersonId,
    subtreeFilterLabel,
    totalPeopleCount,
    onSelectPerson,
    onClearSubtreeFilter,
    onUpdatePersonPosition,
    onConnectRelation,
    onDeleteRelationships,
    onUpdateMarriageDate,
    onAddFirstPerson,
    onLoadSample,
  },
  ref
) {
  const reactFlowInstance = useReactFlow();
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  const personById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const templateMeta = getBackgroundTemplateMeta(settings.backgroundTemplate);
  const canvasBgColor = getCanvasBackgroundColor(settings.backgroundTemplate, settings.theme);
  const resolvedLegendStroke = resolveEdgeStrokeColor(settings.edgeColor, settings.theme);

  const handleDeleteEdge = useCallback(
    (relationshipIds: string[], edgeId: string) => {
      onDeleteRelationships(relationshipIds);
      setSelectedEdgeId((curr) => (curr === edgeId ? null : curr));
    },
    [onDeleteRelationships]
  );

  // Clear selectedEdgeId whenever a person card is selected
  useEffect(() => {
    if (selectedPersonId) {
      setSelectedEdgeId(null);
    }
  }, [selectedPersonId]);

  const mappedNodes: PersonFlowNode[] = useMemo(
    () =>
      people.map((person) => ({
        id: person.id,
        type: 'person',
        position: person.position,
        selected: person.id === selectedPersonId,
        data: {
          person,
          cardShape: settings.cardShape,
          isHighlighted: person.id === highlightedPersonId,
          onSelect: (id: string) => {
            setSelectedEdgeId(null);
            onSelectPerson(id);
          },
        },
      })),
    [people, selectedPersonId, highlightedPersonId, settings.cardShape, onSelectPerson]
  );

  const [nodes, setNodes, onNodesChange] = useNodesState<PersonFlowNode>(mappedNodes);

  useEffect(() => {
    setNodes(mappedNodes);
  }, [mappedNodes, setNodes]);

  // Compute orthogonal T-junction & horizontal bus edges directly from live `nodes`
  // so dragging any card updates T-stems, bus bars, and dynamic SVG backgrounds in real time.
  const computedEdges: FamilyFlowEdge[] = useMemo(
    () =>
      buildOrthogonalFamilyEdges(
        nodes,
        relationships,
        settings.edgeColor,
        settings.theme,
        canvasBgColor,
        selectedEdgeId,
        handleDeleteEdge,
        onUpdateMarriageDate
      ),
    [
      nodes,
      relationships,
      settings.edgeColor,
      settings.theme,
      canvasBgColor,
      selectedEdgeId,
      handleDeleteEdge,
      onUpdateMarriageDate,
    ]
  );

  const [edges, setEdges, onEdgesChange] = useEdgesState<FamilyFlowEdge>(computedEdges);

  useEffect(() => {
    setEdges(computedEdges);
  }, [computedEdges, setEdges]);

  // Clear selectedEdgeId if that visual edge no longer exists
  useEffect(() => {
    if (selectedEdgeId && !computedEdges.some((e) => e.id === selectedEdgeId)) {
      setSelectedEdgeId(null);
    }
  }, [computedEdges, selectedEdgeId]);

  // Support Delete / Backspace key to remove the currently selected relationship edge
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!selectedEdgeId) return;
      if (event.key !== 'Delete' && event.key !== 'Backspace') return;

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const activeEdge = computedEdges.find((e) => e.id === selectedEdgeId);
      if (!activeEdge?.data?.relationshipIds?.length) return;

      event.preventDefault();
      handleDeleteEdge(activeEdge.data.relationshipIds, selectedEdgeId);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedEdgeId, computedEdges, handleDeleteEdge]);

  const handleNodeDragStop: OnNodeDrag<PersonFlowNode> = useCallback(
    (_event, node) => {
      onUpdatePersonPosition(node.id, node.position);
    },
    [onUpdatePersonPosition]
  );

  const handleEdgeClick = useCallback(
    (_event: React.MouseEvent, edge: Edge) => {
      onSelectPerson(null);
      setSelectedEdgeId(edge.id);
    },
    [onSelectPerson]
  );

  const handleConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;

      const srcHandle = connection.sourceHandle ?? '';
      const tgtHandle = connection.targetHandle ?? '';

      const isPartnerConnection =
        srcHandle.startsWith('partner') || tgtHandle.startsWith('partner');

      if (isPartnerConnection) {
        onConnectRelation(connection.source, connection.target, 'partner');
        return;
      }

      if (srcHandle === 'parent-target' && tgtHandle === 'child-source') {
        onConnectRelation(connection.target, connection.source, 'parent-child');
      } else {
        onConnectRelation(connection.source, connection.target, 'parent-child');
      }
    },
    [onConnectRelation]
  );

  useImperativeHandle(
    ref,
    () => ({
      focusPerson: (personId: string, sidebarOpen = true) => {
        const node = reactFlowInstance.getNode(personId);
        const person = personById.get(personId);
        const pos = node?.position ?? person?.position;
        if (!pos) return;

        const targetZoom = 1.0;
        const width = node?.measured?.width ?? NODE_WIDTH;
        const height = node?.measured?.height ?? NODE_HEIGHT;
        const sidebarOffsetPx =
          sidebarOpen && window.innerWidth >= 768 ? 210 / targetZoom : 0;

        void reactFlowInstance.setCenter(
          pos.x + width / 2 + sidebarOffsetPx,
          pos.y + height / 2,
          { zoom: targetZoom, duration: 600 }
        );
      },
      fitAll: () => {
        void reactFlowInstance.fitView({
          duration: 500,
          padding: 0.18,
          maxZoom: 1.0,
        });
      },
      getMeasuredDimensions: () => {
        const dims: Record<string, { width: number; height: number }> = {};
        for (const node of reactFlowInstance.getNodes()) {
          if (node.measured?.width && node.measured?.height) {
            dims[node.id] = {
              width: Math.ceil(node.measured.width),
              height: Math.ceil(node.measured.height),
            };
          }
        }
        return dims;
      },
      exportPng: async () => {
        const currentNodes = reactFlowInstance.getNodes() as PersonFlowNode[];
        if (currentNodes.length === 0) return false;

        const viewportEl = document.querySelector<HTMLElement>('.react-flow__viewport');
        if (!viewportEl) return false;

        const bgBounds =
          settings.backgroundTemplate !== 'minimal'
            ? computeBackgroundBounds(currentNodes, settings.backgroundTemplate)
            : null;

        const exportRect = bgBounds
          ? {
              x: bgBounds.x,
              y: bgBounds.y,
              width: bgBounds.width,
              height: bgBounds.height,
            }
          : getNodesBounds(currentNodes);

        const margin = bgBounds ? 40 : 80;
        const imageWidth = Math.max(1080, Math.ceil(exportRect.width + margin * 2));
        const imageHeight = Math.max(720, Math.ceil(exportRect.height + margin * 2));

        const viewport = getViewportForBounds(
          exportRect,
          imageWidth,
          imageHeight,
          0.2,
          1.5,
          0.04
        );

        const dataUrl = await toPng(viewportEl, {
          backgroundColor: canvasBgColor,
          width: imageWidth,
          height: imageHeight,
          pixelRatio: 2,
          style: {
            width: `${imageWidth}px`,
            height: `${imageHeight}px`,
            transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
          },
        });

        const link = document.createElement('a');
        const dateStamp = new Date().toISOString().slice(0, 10);
        link.download = `drzewo-genealogiczne-${dateStamp}.png`;
        link.href = dataUrl;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        return true;
      },
    }),
    [reactFlowInstance, personById, settings.backgroundTemplate, canvasBgColor]
  );

  return (
    <div
      className="relative h-full w-full transition-colors duration-300"
      style={{ backgroundColor: canvasBgColor }}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeDragStop={handleNodeDragStop}
        onEdgeClick={handleEdgeClick}
        onConnect={handleConnect}
        onPaneClick={() => {
          setSelectedEdgeId(null);
          onSelectPerson(null);
        }}
        deleteKeyCode={null}
        connectionMode={ConnectionMode.Loose}
        fitView
        fitViewOptions={{ padding: 0.18, maxZoom: 0.95 }}
        minZoom={0.2}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
        defaultEdgeOptions={{ type: 'family' }}
        style={{ backgroundColor: canvasBgColor }}
      >
        {/* Dynamic Vector SVG Backdrop Layer inside .react-flow__viewport */}
        <TreeBackgroundSvg
          nodes={nodes}
          template={settings.backgroundTemplate}
          theme={settings.theme}
        />

        <Background
          variant={BackgroundVariant.Dots}
          gap={24}
          size={1.1}
          color={settings.theme === 'dark' ? templateMeta.dotDark : templateMeta.dotLight}
        />

        <Controls
          position="bottom-left"
          showInteractive={false}
          className="!rounded-xl !border !border-slate-200 !bg-white/95 !shadow-md dark:!border-slate-700/80 dark:!bg-slate-900/95"
        />

        {settings.showMinimap && people.length > 0 && (
          <MiniMap
            position="bottom-right"
            pannable
            zoomable
            nodeStrokeWidth={2}
            nodeColor={(node) => {
              const person = (node.data as PersonNodeData | undefined)?.person;
              return person ? (COLOR_TAGS[person.colorTag]?.minimapColor ?? '#94a3b8') : '#94a3b8';
            }}
            maskColor={
              settings.theme === 'dark' ? 'rgba(11, 17, 20, 0.72)' : 'rgba(246, 242, 233, 0.72)'
            }
            className="!rounded-xl !border !border-slate-200 !bg-white/95 !shadow-md dark:!border-slate-700/80 dark:!bg-slate-900/95"
          />
        )}
      </ReactFlow>

      {/* Active Subtree Filter Banner */}
      {subtreeFilterLabel && (
        <div
          role="status"
          className="absolute top-3.5 left-1/2 z-20 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-2.5 rounded-full border border-[#1f3a2e]/25 bg-white/95 py-1.5 pr-2 pl-3.5 text-xs shadow-md backdrop-blur-md dark:border-emerald-700/60 dark:bg-slate-900/95"
        >
          <GitBranch className="h-3.5 w-3.5 shrink-0 text-[#1f3a2e] dark:text-emerald-400" />
          <span className="truncate text-slate-700 dark:text-slate-200">
            Widok od:{' '}
            <strong className="font-semibold text-slate-900 dark:text-white">
              {subtreeFilterLabel}
            </strong>
            <span className="ml-1.5 hidden text-[11px] text-slate-400 sm:inline">
              ({people.length} z {totalPeopleCount})
            </span>
          </span>
          <button
            type="button"
            onClick={onClearSubtreeFilter}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#1f3a2e] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#2d4c3b] dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            <RotateCcw className="h-3 w-3" />
            Pokaż całe drzewo
          </button>
        </div>
      )}

      {/* Subtle Bottom-Center Legend */}
      {people.length > 0 && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 hidden -translate-x-1/2 items-center gap-3.5 whitespace-nowrap rounded-full border border-slate-200/90 bg-white/90 px-4 py-1.5 text-[11px] font-medium text-slate-600 shadow-xs backdrop-blur-md md:flex dark:border-slate-700/80 dark:bg-slate-900/90 dark:text-slate-300">
          <span className="flex shrink-0 items-center gap-1.5">
            <span
              className="inline-block h-0.5 w-4"
              style={{ backgroundColor: resolvedLegendStroke }}
            />
            Rodzina / Partnerzy
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            <span
              className="inline-block h-0.5 w-4 border-t-2 border-dashed"
              style={{ borderColor: resolvedLegendStroke }}
            />
            Adopcja
          </span>
          <span className="hidden shrink-0 border-l border-slate-200 pl-3 text-slate-400 xl:inline dark:border-slate-700 dark:text-slate-500">
            Kliknij linię, aby usunąć (lub Delete)
          </span>
        </div>
      )}

      {/* Empty State */}
      {people.length === 0 && (
        <div className="absolute inset-0 z-10 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white/95 p-8 text-center shadow-xl backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Trees className="h-7 w-7" />
            </div>
            <h2 className="font-serif text-xl font-semibold text-slate-900 dark:text-slate-100">
              Twoje drzewo jest jeszcze puste
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              Dodaj pierwszą osobę, aby rozpocząć tworzenie historii swojej rodziny, lub załaduj
              przykładowe 3-pokoleniowe drzewo.
            </p>
            <div className="mt-6 flex flex-col justify-center gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={onAddFirstPerson}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" />
                Dodaj pierwszą osobę
              </button>
              <button
                type="button"
                onClick={onLoadSample}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Sparkles className="h-4 w-4 text-amber-500" />
                Załaduj przykład
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
