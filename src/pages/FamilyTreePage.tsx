import { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getMembers, getTreeCache, saveTreeCache, buildTree, getChildrenOf } from '../lib/api';
import type { Member, TreeNode } from '../types';
import {
  ZoomIn,
  ZoomOut,
  Maximize,
  Search,
  X,
  ChevronDown,
  ChevronRight,
  Calendar,
  Crown,
  FileText,
  Heart,
  Edit,
  Users as UsersIcon,
  RefreshCw,
} from 'lucide-react';

const NODE_W = 160;
const NODE_H = 68;
const SPOUSE_GAP = 16;
const H_GAP = 36;
const V_GAP = 80;

interface LayoutNode {
  x: number;
  y: number;
  node: TreeNode;
  spouseX: number | null;
}

function coupleWidth(node: TreeNode): number {
  return node.spouse_id ? NODE_W * 2 + SPOUSE_GAP : NODE_W;
}

function layoutTree(nodes: TreeNode[], collapsed: Set<string>): LayoutNode[] {
  const result: LayoutNode[] = [];

  function getSubtreeWidth(node: TreeNode): number {
    if (collapsed.has(node.id) || !node.children || node.children.length === 0) {
      return coupleWidth(node);
    }
    const childrenWidth = node.children.reduce((sum, c) => sum + getSubtreeWidth(c), 0)
      + (node.children.length - 1) * H_GAP;
    return Math.max(coupleWidth(node), childrenWidth);
  }

  function layout(node: TreeNode, x: number, y: number) {
    const width = getSubtreeWidth(node);
    const cw = coupleWidth(node);
    const coupleX = x + width / 2 - cw / 2;
    result.push({ x: coupleX, y, node, spouseX: node.spouse_id ? coupleX + NODE_W + SPOUSE_GAP : null });

    if (!collapsed.has(node.id) && node.children && node.children.length > 0) {
      const childY = y + NODE_H + V_GAP;
      const childrenWidth = node.children.reduce((sum, c) => sum + getSubtreeWidth(c), 0)
        + (node.children.length - 1) * H_GAP;
      let childX = x + width / 2 - childrenWidth / 2;
      for (const child of node.children) {
        const childWidth = getSubtreeWidth(child);
        layout(child, childX, childY);
        childX += childWidth + H_GAP;
      }
    }
  }

  let startX = 0;
  for (const root of nodes) {
    const w = getSubtreeWidth(root);
    layout(root, startX, 0);
    startX += w + H_GAP * 2;
  }

  return result;
}

function NodeCard({ x, y, node, isSelected, isSearchHit, onClick, onToggleCollapse, isCollapsed, hasChildren }: {
  x: number; y: number; node: TreeNode; isSelected: boolean; isSearchHit: boolean;
  onClick: () => void; onToggleCollapse: () => void; isCollapsed: boolean; hasChildren: boolean;
}) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect
        width={NODE_W}
        height={NODE_H}
        rx={10}
        className={`transition-all duration-200 ${
          isSelected
            ? 'fill-slate-900 stroke-slate-900 stroke-2'
            : isSearchHit
            ? 'fill-amber-50 stroke-amber-400 stroke-2'
            : 'fill-white stroke-slate-200 stroke-1.5'
        }`}
      />
      {hasChildren && (
        <g onClick={(e) => { e.stopPropagation(); onToggleCollapse(); }} className="cursor-pointer">
          <circle
            cx={NODE_W / 2}
            cy={NODE_H}
            r={10}
            className={`fill-white ${isSelected ? 'stroke-slate-900' : 'stroke-slate-300'} stroke-1.5`}
          />
          {isCollapsed ? (
            <ChevronRight x={NODE_W / 2 - 5} y={NODE_H - 5} width={10} height={10} className={isSelected ? 'text-slate-900' : 'text-slate-500'} />
          ) : (
            <ChevronDown x={NODE_W / 2 - 5} y={NODE_H - 5} width={10} height={10} className={isSelected ? 'text-slate-900' : 'text-slate-500'} />
          )}
        </g>
      )}
      <foreignObject width={NODE_W - 14} height={NODE_H - 12} x={7} y={6}>
        <div
          className={`h-full flex items-center gap-2 cursor-pointer ${isSelected ? 'text-white' : 'text-slate-900'}`}
          onClick={onClick}
        >
          <div
            className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
              isSelected
                ? 'bg-slate-700 text-white'
                : node.gender === 'Male' ? 'bg-blue-100 text-blue-700' : 'bg-pink-100 text-pink-700'
            }`}
          >
            {node.photo_url ? (
              <img src={node.photo_url} alt="" className="w-7 h-7 rounded-full object-cover" />
            ) : (
              node.full_name.charAt(0)
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className={`text-[11px] font-semibold truncate ${isSelected ? 'text-white' : 'text-slate-900'}`}>
              {node.full_name}
            </p>
            <p className={`text-[9px] truncate ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
              {node.gender}{node.date_of_birth ? ` · ${node.date_of_birth}` : ''}
            </p>
            {node.is_root && (
              <span className={`text-[8px] font-medium px-1 py-0.5 rounded ${
                isSelected ? 'bg-amber-500 text-white' : 'bg-amber-100 text-amber-700'
              }`}>Root</span>
            )}
          </div>
        </div>
      </foreignObject>
    </g>
  );
}

export default function FamilyTreePage() {
  const queryClient = useQueryClient();
  const containerRef = useRef<HTMLDivElement>(null);

  // React state for rendering
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [showSearch, setShowSearch] = useState(false);
  const [panelMember, setPanelMember] = useState<Member | null>(null);
  const [panelChildren, setPanelChildren] = useState<Member[]>([]);
  const [isMobile, setIsMobile] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  // Ref to track if we're in a gesture (to prevent node clicks during drag)
  const gestureActiveRef = useRef(false);
  const pointerStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const pinchStartRef = useRef<{
    distance: number;
    scale: number;
    panX: number;
    panY: number;
    centerX: number;
    centerY: number;
  } | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const animationFrameRef = useRef<number | null>(null);

  // Current values refs (for animation frame updates)
  const currentValuesRef = useRef({ scale: 1, panX: 0, panY: 0 });

  // Detect mobile viewport
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const { data: members } = useQuery<Member[]>({
    queryKey: ['members'],
    queryFn: getMembers,
  });

  const { data: treeCache, isLoading: treeLoading } = useQuery({
    queryKey: ['tree-cache'],
    queryFn: getTreeCache,
  });

  const treeData = useMemo<TreeNode[]>(() => {
    if (treeCache?.tree_data) return treeCache.tree_data as TreeNode[];
    if (members && members.length > 0) {
      const tree = buildTree(members);
      saveTreeCache(tree);
      return tree;
    }
    return [];
  }, [treeCache, members]);

  const regenerateTree = useCallback(async () => {
    if (members) {
      const tree = buildTree(members);
      await saveTreeCache(tree);
      queryClient.invalidateQueries({ queryKey: ['tree-cache'] });
    }
  }, [members, queryClient]);

  const layoutNodes = useMemo(() => layoutTree(treeData, collapsed), [treeData, collapsed]);

  const searchResults = useMemo(() => {
    if (!search) return new Set<string>();
    return new Set(
      members
        ?.filter((m) => m.full_name.toLowerCase().includes(search.toLowerCase()))
        .map((m) => m.id) ?? []
    );
  }, [search, members]);

  const bounds = useMemo(() => {
    if (layoutNodes.length === 0) return { width: 800, height: 600, minX: 0, minY: 0 };
    let minX = Infinity, maxX = 0, minY = Infinity, maxY = 0;
    for (const ln of layoutNodes) {
      if (ln.x < minX) minX = ln.x;
      const rightEdge = ln.spouseX !== null ? ln.spouseX + NODE_W : ln.x + NODE_W;
      if (rightEdge > maxX) maxX = rightEdge;
      if (ln.y < minY) minY = ln.y;
      if (ln.y + NODE_H > maxY) maxY = ln.y + NODE_H;
    }
    return {
      width: maxX - minX + 100,
      height: maxY + 100,
      minX: minX - 50,
      minY: minY - 50
    };
  }, [layoutNodes]);

  // Auto-center tree on initial load
  useEffect(() => {
    if (containerRef.current && layoutNodes.length > 0) {
      const container = containerRef.current;
      const containerWidth = container.clientWidth;
      const containerHeight = container.clientHeight;
      const treeWidth = bounds.width;
      const treeHeight = bounds.height;
      const padding = 40;

      const fitScale = Math.min(
        (containerWidth - padding * 2) / treeWidth,
        (containerHeight - padding * 2) / treeHeight,
        1
      );

      const scaledWidth = treeWidth * fitScale;
      const scaledHeight = treeHeight * fitScale;
      const offsetX = (containerWidth - scaledWidth) / 2 - bounds.minX * fitScale;
      const offsetY = (containerHeight - scaledHeight) / 2 - bounds.minY * fitScale;

      setScale(fitScale);
      setPan({ x: offsetX, y: offsetY });
      currentValuesRef.current = { scale: fitScale, panX: offsetX, panY: offsetY };
    }
  }, [treeData.length > 0, bounds.width, bounds.height, bounds.minX, bounds.minY]);

  // Flush current values to React state
  const flushToState = useCallback(() => {
    const { scale: s, panX, panY } = currentValuesRef.current;
    setScale(s);
    setPan({ x: panX, y: panY });
  }, []);

  // Schedule animation frame update
  const scheduleUpdate = useCallback(() => {
    if (animationFrameRef.current !== null) return;
    animationFrameRef.current = requestAnimationFrame(() => {
      flushToState();
      animationFrameRef.current = null;
    });
  }, [flushToState]);

  const selectMember = useCallback(async (id: string) => {
    // Don't select if we were just dragging
    if (gestureActiveRef.current) return;

    setSelectedId(id);
    const member = members?.find((m) => m.id === id);
    if (member) {
      const father = member.father_id ? members?.find((m2) => m2.id === member.father_id) ?? null : null;
      const mother = member.mother_id ? members?.find((m2) => m2.id === member.mother_id) ?? null : null;
      const spouse = member.spouse_id ? members?.find((m2) => m2.id === member.spouse_id) ?? null : null;
      setPanelMember({ ...member, father, mother, spouse } as any);

      if (isMobile) {
        setSheetOpen(true);
      }

      try {
        const children = await getChildrenOf(id);
        setPanelChildren(children);
      } catch {
        setPanelChildren([]);
      }
    }

    const layoutNode = layoutNodes.find((ln) => ln.node.id === id);
    if (layoutNode && containerRef.current) {
      const container = containerRef.current;
      const isSpousePos = layoutNode.node.spouse_id === id;
      const cx = isSpousePos && layoutNode.spouseX !== null
        ? layoutNode.spouseX + NODE_W / 2
        : layoutNode.x + NODE_W / 2;
      const cy = layoutNode.y + NODE_H / 2;

      const { scale: currentScale } = currentValuesRef.current;
      const newPanX = container.clientWidth / 2 - cx * currentScale;
      const newPanY = container.clientHeight / 2 - cy * currentScale;

      currentValuesRef.current.panX = newPanX;
      currentValuesRef.current.panY = newPanY;
      flushToState();
    }
  }, [members, layoutNodes, isMobile, flushToState]);

  // Get distance between two points
  const getDistance = (x1: number, y1: number, x2: number, y2: number): number => {
    return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
  };

  // Pointer down handler
  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    // Ignore if clicking on interactive elements
    const target = e.target as HTMLElement;
    if (target.closest('foreignObject') || target.closest('button') || target.closest('circle')) {
      return;
    }

    // Capture pointer
    (e.target as HTMLElement).setPointerCapture(e.pointerId);

    // Add pointer to tracking
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const pointerCount = activePointersRef.current.size;

    if (pointerCount === 1) {
      // Single pointer - setup for potential pan
      const pointer = activePointersRef.current.get(e.pointerId)!;
      pointerStartRef.current = {
        x: pointer.x,
        y: pointer.y,
        panX: currentValuesRef.current.panX,
        panY: currentValuesRef.current.panY,
      };
      gestureActiveRef.current = false;
    } else if (pointerCount === 2) {
      // Two pointers - setup for pinch zoom
      const pointers = Array.from(activePointersRef.current.values());
      const p1 = pointers[0];
      const p2 = pointers[1];

      const distance = getDistance(p1.x, p1.y, p2.x, p2.y);
      const centerX = (p1.x + p2.x) / 2;
      const centerY = (p1.y + p2.y) / 2;

      pinchStartRef.current = {
        distance,
        scale: currentValuesRef.current.scale,
        panX: currentValuesRef.current.panX,
        panY: currentValuesRef.current.panY,
        centerX,
        centerY,
      };

      // Clear single pointer state
      pointerStartRef.current = null;
      gestureActiveRef.current = true;
    }
  }, []);

  // Pointer move handler
  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    const pointer = activePointersRef.current.get(e.pointerId);
    if (!pointer) return;

    // Update pointer position
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    activePointersRef.current.set(e.pointerId, pointer);

    const pointerCount = activePointersRef.current.size;

    if (pointerCount === 1 && pointerStartRef.current) {
      // Single pointer pan
      const start = pointerStartRef.current;
      const currentPointer = Array.from(activePointersRef.current.values())[0];

      const dx = currentPointer.x - start.x;
      const dy = currentPointer.y - start.y;

      // Mark as gesture if moved enough
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
        gestureActiveRef.current = true;
      }

      if (gestureActiveRef.current) {
        currentValuesRef.current.panX = start.panX + dx;
        currentValuesRef.current.panY = start.panY + dy;
        scheduleUpdate();
      }
    } else if (pointerCount === 2 && pinchStartRef.current) {
      // Two pointer pinch zoom
      const pointers = Array.from(activePointersRef.current.values());
      const p1 = pointers[0];
      const p2 = pointers[1];

      const start = pinchStartRef.current;
      const currentDistance = getDistance(p1.x, p1.y, p2.x, p2.y);

      // Calculate new scale
      let newScale = start.scale * (currentDistance / start.distance);
      newScale = Math.min(3, Math.max(0.2, newScale));

      // Calculate midpoint
      const currentCenterX = (p1.x + p2.x) / 2;
      const currentCenterY = (p1.y + p2.y) / 2;

      // Calculate the point under the center before zoom
      const pointX = (currentCenterX - start.panX) / start.scale;
      const pointY = (currentCenterY - start.panY) / start.scale;

      // Calculate new pan to keep the point under center
      const newPanX = currentCenterX - pointX * newScale;
      const newPanY = currentCenterY - pointY * newScale;

      currentValuesRef.current.scale = newScale;
      currentValuesRef.current.panX = newPanX;
      currentValuesRef.current.panY = newPanY;
      scheduleUpdate();
    }
  }, [scheduleUpdate]);

  // Pointer up handler
  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    activePointersRef.current.delete(e.pointerId);

    // Cancel any pending animation frame
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }

    // Flush state immediately
    flushToState();

    const pointerCount = activePointersRef.current.size;

    if (pointerCount === 1) {
      // Transition from pinch to pan - reinitialize pan state
      const remainingPointer = Array.from(activePointersRef.current.values())[0];
      pointerStartRef.current = {
        x: remainingPointer.x,
        y: remainingPointer.y,
        panX: currentValuesRef.current.panX,
        panY: currentValuesRef.current.panY,
      };
      pinchStartRef.current = null;
      gestureActiveRef.current = false;
    } else if (pointerCount === 0) {
      // All pointers released - reset state
      pointerStartRef.current = null;
      pinchStartRef.current = null;
      // Reset gesture flag after a short delay to allow click detection
      setTimeout(() => {
        gestureActiveRef.current = false;
      }, 10);
    }
  }, [flushToState]);

  // Pointer cancel handler
  const handlePointerCancel = useCallback((e: React.PointerEvent) => {
    activePointersRef.current.delete(e.pointerId);

    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }

    flushToState();

    if (activePointersRef.current.size === 0) {
      pointerStartRef.current = null;
      pinchStartRef.current = null;
      gestureActiveRef.current = false;
    }
  }, [flushToState]);

  // Wheel handler for desktop zoom
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();

    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const { scale: currentScale, panX, panY } = currentValuesRef.current;

    // Calculate scale change
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    let newScale = currentScale * delta;
    newScale = Math.min(3, Math.max(0.2, newScale));

    // Calculate the point under cursor before zoom
    const pointX = (mouseX - panX) / currentScale;
    const pointY = (mouseY - panY) / currentScale;

    // Adjust pan to keep the point under cursor
    const newPanX = mouseX - pointX * newScale;
    const newPanY = mouseY - pointY * newScale;

    currentValuesRef.current.scale = newScale;
    currentValuesRef.current.panX = newPanX;
    currentValuesRef.current.panY = newPanY;

    setScale(newScale);
    setPan({ x: newPanX, y: newPanY });
  }, []);

  // Zoom buttons
  const zoomIn = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    const centerX = container.clientWidth / 2;
    const centerY = container.clientHeight / 2;
    const { scale: currentScale, panX, panY } = currentValuesRef.current;

    let newScale = currentScale * 1.2;
    newScale = Math.min(3, newScale);

    const pointX = (centerX - panX) / currentScale;
    const pointY = (centerY - panY) / currentScale;

    const newPanX = centerX - pointX * newScale;
    const newPanY = centerY - pointY * newScale;

    currentValuesRef.current.scale = newScale;
    currentValuesRef.current.panX = newPanX;
    currentValuesRef.current.panY = newPanY;

    setScale(newScale);
    setPan({ x: newPanX, y: newPanY });
  }, []);

  const zoomOut = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    const centerX = container.clientWidth / 2;
    const centerY = container.clientHeight / 2;
    const { scale: currentScale, panX, panY } = currentValuesRef.current;

    let newScale = currentScale / 1.2;
    newScale = Math.max(0.2, newScale);

    const pointX = (centerX - panX) / currentScale;
    const pointY = (centerY - panY) / currentScale;

    const newPanX = centerX - pointX * newScale;
    const newPanY = centerY - pointY * newScale;

    currentValuesRef.current.scale = newScale;
    currentValuesRef.current.panX = newPanX;
    currentValuesRef.current.panY = newPanY;

    setScale(newScale);
    setPan({ x: newPanX, y: newPanY });
  }, []);

  const resetView = useCallback(() => {
    if (containerRef.current && layoutNodes.length > 0) {
      const container = containerRef.current;
      const containerWidth = container.clientWidth;
      const containerHeight = container.clientHeight;
      const treeWidth = bounds.width;
      const treeHeight = bounds.height;
      const padding = 40;

      const fitScale = Math.min(
        (containerWidth - padding * 2) / treeWidth,
        (containerHeight - padding * 2) / treeHeight,
        1
      );

      const scaledWidth = treeWidth * fitScale;
      const scaledHeight = treeHeight * fitScale;
      const offsetX = (containerWidth - scaledWidth) / 2 - bounds.minX * fitScale;
      const offsetY = (containerHeight - scaledHeight) / 2 - bounds.minY * fitScale;

      currentValuesRef.current = { scale: fitScale, panX: offsetX, panY: offsetY };

      setScale(fitScale);
      setPan({ x: offsetX, y: offsetY });
    }
  }, [bounds, layoutNodes.length]);

  const toggleCollapse = useCallback((id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const closeSheet = useCallback(() => {
    setSheetOpen(false);
    setTimeout(() => setPanelMember(null), 300);
  }, []);

  const drawLines = useCallback((nodes: TreeNode[], collapsedSet: Set<string>): JSX.Element[] => {
    const lines: JSX.Element[] = [];
    const nodeMap = new Map(layoutNodes.map((ln) => [ln.node.id, ln]));

    function traverse(node: TreeNode) {
      const parentLayout = nodeMap.get(node.id);
      if (!parentLayout) return;

      if (parentLayout.spouseX !== null) {
        const spouseY = parentLayout.y + NODE_H / 2;
        lines.push(
          <line
            key={`spouse-${node.id}`}
            x1={parentLayout.x + NODE_W}
            y1={spouseY}
            x2={parentLayout.spouseX}
            y2={spouseY}
            stroke="#94a3b8"
            strokeWidth="2"
            strokeDasharray="6 3"
          />
        );
        const midX = parentLayout.x + NODE_W + SPOUSE_GAP / 2;
        lines.push(
          <text
            key={`heart-${node.id}`}
            x={midX}
            y={spouseY + 1}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize="10"
            fill="#f43f5e"
          >
            &#9829;
          </text>
        );
      }

      if (collapsedSet.has(node.id) || !node.children) return;

      const cw = coupleWidth(node);
      const px = parentLayout.x + cw / 2;
      const py = parentLayout.y + NODE_H;

      for (const child of node.children) {
        const childLayout = nodeMap.get(child.id);
        if (!childLayout) continue;
        const childCW = coupleWidth(child);
        const cx = childLayout.x + childCW / 2;
        const cy = childLayout.y;
        const midY = py + (cy - py) / 2;

        lines.push(
          <path
            key={`${node.id}-${child.id}`}
            d={`M ${px} ${py} L ${px} ${midY} L ${cx} ${midY} L ${cx} ${cy}`}
            fill="none"
            stroke="#cbd5e1"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        );

        traverse(child);
      }
    }

    for (const root of nodes) traverse(root);
    return lines;
  }, [layoutNodes]);

  if (treeLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin w-8 h-8 border-2 border-slate-300 border-t-slate-900 rounded-full" />
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Family Tree</h1>
          <p className="text-slate-500 mt-1 hidden sm:block">Interactive family tree visualization</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={regenerateTree}
            className="flex items-center active:scale-90 active:shadow-sm active:translate-y-0.2 gap-1.5 px-3 py-2 text-sm text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            title="Regenerate Tree"
          >
            <RefreshCw className="w-4 h-4" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden">
            <button onClick={zoomOut} className="p-2 hover:bg-slate-50 transition-colors" title="Zoom Out">
              <ZoomOut className="w-4 h-4 text-slate-600" />
            </button>
            <span className="px-2 text-xs text-slate-500 border-x border-slate-300 min-w-[3rem] text-center">
              {Math.round(scale * 100)}%
            </span>
            <button onClick={zoomIn} className="p-2 hover:bg-slate-50 transition-colors" title="Zoom In">
              <ZoomIn className="w-4 h-4 text-slate-600" />
            </button>
            <button onClick={resetView} className="p-2 hover:bg-slate-50 border-l border-slate-300 transition-colors" title="Reset View">
              <Maximize className="w-4 h-4 text-slate-600" />
            </button>
          </div>
          <div className="relative">
            {showSearch ? (
              <div className="flex items-center gap-1 border border-slate-300 rounded-lg px-2">
                <Search className="w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search members..."
                  className="py-2 text-sm outline-none w-32 sm:w-40 bg-transparent"
                  autoFocus
                />
                <button onClick={() => { setSearch(''); setShowSearch(false); }} className="p-1 hover:bg-slate-100 rounded">
                  <X className="w-3 h-3 text-slate-400" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowSearch(true)}
                className="p-2 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                title="Search"
              >
                <Search className="w-4 h-4 text-slate-600" />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 flex relative overflow-hidden">
        <div
          ref={containerRef}
          className="flex-1 bg-slate-50 rounded-xl border border-slate-200 overflow-hidden relative"
          style={{ touchAction: 'none' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onWheel={handleWheel}
        >
          {treeData.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <UsersIcon className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <p className="text-slate-500">No family tree data yet</p>
                <Link to="/members/add" className="text-sm text-slate-900 underline mt-2 inline-block">
                  Add members to get started
                </Link>
              </div>
            </div>
          ) : (
            <svg
              width="100%"
              height="100%"
              className="w-full h-full"
              style={{ display: 'block' }}
            >
              <g transform={`translate(${pan.x}, ${pan.y}) scale(${scale})`}>
                {drawLines(treeData, collapsed)}
                {layoutNodes.map((ln) => {
                  const { x, y, node, spouseX } = ln;
                  const isPrimarySelected = selectedId === node.id;
                  const isSearchHit = searchResults.has(node.id);

                  return (
                    <g key={node.id}>
                      <NodeCard
                        x={x}
                        y={y}
                        node={node}
                        isSelected={isPrimarySelected}
                        isSearchHit={isSearchHit}
                        onClick={() => selectMember(node.id)}
                        onToggleCollapse={() => toggleCollapse(node.id)}
                        isCollapsed={collapsed.has(node.id)}
                        hasChildren={!!node.children && node.children.length > 0}
                      />
                      {spouseX !== null && node.spouse_name && (
                        <NodeCard
                          x={spouseX}
                          y={y}
                          node={{
                            id: node.spouse_id!,
                            full_name: node.spouse_name,
                            gender: node.spouse_gender ?? 'Female',
                            date_of_birth: null,
                            photo_url: node.spouse_photo_url ?? '',
                            is_root: false,
                            father_id: null,
                            mother_id: null,
                            spouse_id: node.id,
                            children: [],
                          }}
                          isSelected={selectedId === node.spouse_id}
                          isSearchHit={searchResults.has(node.spouse_id!)}
                          onClick={() => selectMember(node.spouse_id!)}
                          onToggleCollapse={() => {}}
                          isCollapsed={false}
                          hasChildren={false}
                        />
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>
          )}
        </div>

        {/* Desktop Side Panel */}
        {!isMobile && panelMember && (
          <div className="w-80 shrink-0 bg-white border-l border-slate-200 overflow-y-auto ml-3 rounded-xl">
            <div className="p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-slate-900">Member Details</h3>
                <button onClick={() => setPanelMember(null)} className="p-1 hover:bg-slate-100 rounded">
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>

              <div className="flex items-center gap-3 mb-5">
                {panelMember.photo_url ? (
                  <img src={panelMember.photo_url} alt="" className="w-12 h-12 rounded-full object-cover" />
                ) : (
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold ${
                    panelMember.gender === 'Male' ? 'bg-blue-100 text-blue-700' : 'bg-pink-100 text-pink-700'
                  }`}>
                    {panelMember.full_name.charAt(0)}
                  </div>
                )}
                <div>
                  <p className="font-semibold text-slate-900">{panelMember.full_name}</p>
                  <span className={`text-xs font-medium px-2 py-0.5 rounded ${
                    panelMember.gender === 'Male' ? 'bg-blue-100 text-blue-700' : 'bg-pink-100 text-pink-700'
                  }`}>{panelMember.gender}</span>
                  {panelMember.is_root && (
                    <span className="text-xs font-medium bg-amber-100 text-amber-700 px-2 py-0.5 rounded ml-1">Root</span>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-start gap-2">
                  <Calendar className="w-4 h-4 text-slate-400 mt-0.5" />
                  <div>
                    <p className="text-[10px] font-medium text-slate-500 uppercase">Date of Birth</p>
                    <p className="text-sm text-slate-900">{panelMember.date_of_birth ?? 'Not recorded'}</p>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <Heart className="w-4 h-4 text-rose-400 mt-0.5" />
                  <div>
                    <p className="text-[10px] font-medium text-slate-500 uppercase">
                      {panelMember.gender === 'Male' ? 'Wife' : 'Husband'}
                    </p>
                    <p className="text-sm text-slate-900">{(panelMember as any).spouse?.full_name ?? 'Not recorded'}</p>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <Crown className="w-4 h-4 text-blue-400 mt-0.5" />
                  <div>
                    <p className="text-[10px] font-medium text-slate-500 uppercase">Father</p>
                    <p className="text-sm text-slate-900">{(panelMember as any).father?.full_name ?? 'Not recorded'}</p>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <Crown className="w-4 h-4 text-pink-400 mt-0.5" />
                  <div>
                    <p className="text-[10px] font-medium text-slate-500 uppercase">Mother</p>
                    <p className="text-sm text-slate-900">{(panelMember as any).mother?.full_name ?? 'Not recorded'}</p>
                  </div>
                </div>

                {panelMember.notes && (
                  <div className="flex items-start gap-2">
                    <FileText className="w-4 h-4 text-slate-400 mt-0.5" />
                    <div>
                      <p className="text-[10px] font-medium text-slate-500 uppercase">Notes</p>
                      <p className="text-sm text-slate-900">{panelMember.notes}</p>
                    </div>
                  </div>
                )}

                {panelChildren.length > 0 && (
                  <div>
                    <p className="text-[10px] font-medium text-slate-500 uppercase mb-2">
                      Children ({panelChildren.length})
                    </p>
                    <div className="space-y-1.5">
                      {panelChildren.map((c) => (
                        <button
                          key={c.id}
                          onClick={() => selectMember(c.id)}
                          className="w-full flex items-center gap-2 p-2 bg-slate-50 rounded-lg hover:bg-slate-100 text-left transition-colors"
                        >
                          <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold ${
                            c.gender === 'Male' ? 'bg-blue-100 text-blue-700' : 'bg-pink-100 text-pink-700'
                          }`}>
                            {c.full_name.charAt(0)}
                          </div>
                          <span className="text-sm text-slate-900">{c.full_name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-200">
                  <Link
                    to={`/members/${panelMember.id}/edit`}
                    className="flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900 transition-colors"
                  >
                    <Edit className="w-4 h-4" />
                    Edit Member
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Mobile Bottom Sheet */}
        {isMobile && panelMember && (
          <>
            {/* Backdrop */}
            <div
              className={`fixed inset-0 bg-black/30 z-40 transition-opacity duration-300 ${
                sheetOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
              onClick={closeSheet}
            />

            {/* Bottom Sheet */}
            <div
              className={`fixed bottom-0 left-0 right-0 bg-white rounded-t-2xl z-50 transition-transform duration-300 ease-out ${
                sheetOpen ? 'translate-y-0' : 'translate-y-full'
              }`}
              style={{ maxHeight: '70vh' }}
            >
              {/* Drag Handle */}
              <div className="flex justify-center pt-3 pb-2">
                <div className="w-10 h-1 bg-slate-300 rounded-full" />
              </div>

              {/* Header */}
              <div className="flex items-center justify-between px-5 pb-4 border-b border-slate-100">
                <h3 className="font-semibold text-slate-900">Member Details</h3>
                <button
                  onClick={closeSheet}
                  className="p-2 hover:bg-slate-100 rounded-full transition-colors"
                >
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>

              {/* Content */}
              <div className="overflow-y-auto px-5 pb-8" style={{ maxHeight: 'calc(70vh - 80px)' }}>
                <div className="flex items-center gap-3 py-4">
                  {panelMember.photo_url ? (
                    <img src={panelMember.photo_url} alt="" className="w-14 h-14 rounded-full object-cover" />
                  ) : (
                    <div className={`w-14 h-14 rounded-full flex items-center justify-center text-xl font-bold ${
                      panelMember.gender === 'Male' ? 'bg-blue-100 text-blue-700' : 'bg-pink-100 text-pink-700'
                    }`}>
                      {panelMember.full_name.charAt(0)}
                    </div>
                  )}
                  <div>
                    <p className="font-semibold text-slate-900 text-lg">{panelMember.full_name}</p>
                    <div className="flex gap-2 mt-1">
                      <span className={`text-xs font-medium px-2 py-0.5 rounded ${
                        panelMember.gender === 'Male' ? 'bg-blue-100 text-blue-700' : 'bg-pink-100 text-pink-700'
                      }`}>{panelMember.gender}</span>
                      {panelMember.is_root && (
                        <span className="text-xs font-medium bg-amber-100 text-amber-700 px-2 py-0.5 rounded">Root</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center">
                      <Calendar className="w-4 h-4 text-slate-500" />
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Date of Birth</p>
                      <p className="text-sm text-slate-900">{panelMember.date_of_birth ?? 'Not recorded'}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-rose-50 flex items-center justify-center">
                      <Heart className="w-4 h-4 text-rose-400" />
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">
                        {panelMember.gender === 'Male' ? 'Wife' : 'Husband'}
                      </p>
                      <p className="text-sm text-slate-900">{(panelMember as any).spouse?.full_name ?? 'Not recorded'}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center">
                      <Crown className="w-4 h-4 text-blue-400" />
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Father</p>
                      <p className="text-sm text-slate-900">{(panelMember as any).father?.full_name ?? 'Not recorded'}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-pink-50 flex items-center justify-center">
                      <Crown className="w-4 h-4 text-pink-400" />
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Mother</p>
                      <p className="text-sm text-slate-900">{(panelMember as any).mother?.full_name ?? 'Not recorded'}</p>
                    </div>
                  </div>

                  {panelMember.notes && (
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4 text-slate-500" />
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Notes</p>
                        <p className="text-sm text-slate-900">{panelMember.notes}</p>
                      </div>
                    </div>
                  )}

                  {panelChildren.length > 0 && (
                    <div>
                      <p className="text-xs text-slate-500 mb-2">
                        Children ({panelChildren.length})
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {panelChildren.map((c) => (
                          <button
                            key={c.id}
                            onClick={() => {
                              closeSheet();
                              setTimeout(() => selectMember(c.id), 350);
                            }}
                            className="flex items-center gap-2 p-2 bg-slate-50 rounded-lg hover:bg-slate-100 text-left transition-colors"
                          >
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold ${
                              c.gender === 'Male' ? 'bg-blue-100 text-blue-700' : 'bg-pink-100 text-pink-700'
                            }`}>
                              {c.full_name.charAt(0)}
                            </div>
                            <span className="text-sm text-slate-900 truncate">{c.full_name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-4 border-t border-slate-200">
                    <Link
                      to={`/members/${panelMember.id}/edit`}
                      className="flex items-center justify-center gap-2 w-full py-3 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors"
                    >
                      <Edit className="w-4 h-4" />
                      Edit Member
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
