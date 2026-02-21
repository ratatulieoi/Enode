import { useRef, useEffect, useCallback, useState } from 'react';
import { GraphNode, GraphEdge, EmailIdentity, ServiceNode } from '../types';
import { CATEGORY_COLORS, RISK_COLORS } from '../data/constants';

function buildGraphData(emails: EmailIdentity[], services: ServiceNode[]): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const seenIds = new Set<string>();

  emails.forEach((email) => {
    // Skip duplicate IDs
    if (seenIds.has(email.id)) {
      console.warn(`[Enode] Duplicate email ID skipped: ${email.id}`);
      return;
    }
    seenIds.add(email.id);

    nodes.push({
      id: email.id,
      x: Math.random() * 600 + 200,
      y: Math.random() * 400 + 200,
      vx: 0,
      vy: 0,
      type: 'email',
      label: email.email,
      color: email.color,
      radius: 32,
    });
  });

  services.forEach((svc) => {
    // Skip duplicate IDs
    if (seenIds.has(svc.id)) {
      console.warn(`[Enode] Duplicate service ID skipped: ${svc.id}`);
      return;
    }
    seenIds.add(svc.id);

    nodes.push({
      id: svc.id,
      x: Math.random() * 800 + 100,
      y: Math.random() * 600 + 100,
      vx: 0,
      vy: 0,
      type: 'service',
      label: svc.name,
      color: CATEGORY_COLORS[svc.category] || '#6b7280',
      radius: 20,
      category: svc.category,
      riskLevel: svc.riskLevel,
    });

    svc.emailIds.forEach((emailId) => {
      const emailNode = emails.find((e) => e.id === emailId);
      if (emailNode) {
        edges.push({
          source: emailId,
          target: svc.id,
          color: emailNode.color,
        });
      }
    });
  });

  return { nodes, edges };
}

export function useForceGraph(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  emails: EmailIdentity[],
  services: ServiceNode[],
  onNodeClick?: (nodeId: string, nodeType: 'email' | 'service') => void,
  scanningEmailId?: string | null,
  scanProgress?: number,
  onNavigate?: () => void
) {
  const nodesRef = useRef<GraphNode[]>([]);
  const edgesRef = useRef<GraphEdge[]>([]);
  const animFrameRef = useRef<number>(0);
  const dragNodeRef = useRef<GraphNode | null>(null);
  const hoveredNodeRef = useRef<GraphNode | null>(null);
  const offsetRef = useRef({ x: 0, y: 0 });

  const [camera, setCamera] = useState({ panX: 0, panY: 0, zoom: 1 });
  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  // Smooth camera animation: lerp current camera toward this target each frame
  const cameraTargetRef = useRef<{ panX: number; panY: number; zoom: number } | null>(null);
  const cameraAnimatingRef = useRef(false);

  const isPanningRef = useRef(false);
  const lastMouseRef = useRef({ x: 0, y: 0 });
  const hasDraggedRef = useRef(false);
  const mouseDownPosRef = useRef({ x: 0, y: 0 });

  const getNodePosition = useCallback((nodeId: string): { x: number; y: number } | null => {
    const node = nodesRef.current.find(n => n.id === nodeId);
    if (node) {
      return { x: node.x, y: node.y };
    }
    return null;
  }, []);

  const screenToWorld = useCallback((sx: number, sy: number) => {
    const { panX, panY, zoom } = cameraRef.current;
    return {
      x: (sx - panX) / zoom,
      y: (sy - panY) / zoom,
    };
  }, []);

  const worldToScreen = useCallback((wx: number, wy: number) => {
    const { panX, panY, zoom } = cameraRef.current;
    return {
      x: wx * zoom + panX,
      y: wy * zoom + panY,
    };
  }, []);

  useEffect(() => {
    const { nodes, edges } = buildGraphData(emails, services);
    const existingNodes = nodesRef.current;

    // Separate existing from new nodes
    const existingIds = new Set(existingNodes.map(n => n.id));
    const newNodes: GraphNode[] = [];

    nodes.forEach((n) => {
      if (existingIds.has(n.id)) {
        // Preserve existing node position
        const existing = existingNodes.find((e) => e.id === n.id);
        if (existing) {
          n.x = existing.x;
          n.y = existing.y;
          n.vx = existing.vx;
          n.vy = existing.vy;
          n.pinned = existing.pinned;
        }
      } else {
        newNodes.push(n);
      }
    });

    // Calculate centroid of existing nodes
    let centerX = 500;
    let centerY = 400;
    if (existingNodes.length > 0) {
      centerX = existingNodes.reduce((sum, n) => sum + n.x, 0) / existingNodes.length;
      centerY = existingNodes.reduce((sum, n) => sum + n.y, 0) / existingNodes.length;
    }

    // Place new nodes in a circle around centroid to avoid overlap
    const newNodeCount = newNodes.length;
    newNodes.forEach((n, index) => {
      if (newNodeCount === 1) {
        // Single new node: place with small random offset
        n.x = centerX + (Math.random() - 0.5) * 80;
        n.y = centerY + (Math.random() - 0.5) * 80;
      } else {
        // Multiple new nodes: distribute in a circle
        const angle = (index / newNodeCount) * 2 * Math.PI - Math.PI / 2;
        const radius = 80 + Math.random() * 40;
        n.x = centerX + Math.cos(angle) * radius;
        n.y = centerY + Math.sin(angle) * radius;
      }
    });

    nodesRef.current = nodes;
    edgesRef.current = edges;
  }, [emails, services]);

  const simulate = useCallback(() => {
    const nodes = nodesRef.current;
    const edges = edgesRef.current;
    const alpha = 0.3;
    const repulsion = 8000;
    const attraction = 0.005;
    const damping = 0.85;
    const targetLength = 180;

    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[j].x - nodes[i].x;
        const dy = nodes[j].y - nodes[i].y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const force = repulsion / (dist * dist);
        const fx = (dx / dist) * force * alpha;
        const fy = (dy / dist) * force * alpha;
        if (!nodes[i].pinned) { nodes[i].vx -= fx; nodes[i].vy -= fy; }
        if (!nodes[j].pinned) { nodes[j].vx += fx; nodes[j].vy += fy; }
      }
    }

    edges.forEach((edge) => {
      const s = nodes.find((n) => n.id === edge.source);
      const t = nodes.find((n) => n.id === edge.target);
      if (!s || !t) return;
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const force = (dist - targetLength) * attraction * alpha;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      if (!s.pinned) { s.vx += fx; s.vy += fy; }
      if (!t.pinned) { t.vx -= fx; t.vy -= fy; }
    });

    const cx = 500;
    const cy = 400;
    nodes.forEach((n) => {
      if (n.pinned) return;
      n.vx += (cx - n.x) * 0.0005;
      n.vy += (cy - n.y) * 0.0005;
    });

    nodes.forEach((n) => {
      if (n.pinned) return;
      n.vx *= damping;
      n.vy *= damping;
      n.x += n.vx;
      n.y += n.vy;
    });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const draw = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { panX, panY, zoom } = cameraRef.current;

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.clearRect(0, 0, rect.width, rect.height);

      ctx.save();
      ctx.translate(panX, panY);
      ctx.scale(zoom, zoom);

      const nodes = nodesRef.current;
      const edges = edgesRef.current;
      const hovered = hoveredNodeRef.current;

      edges.forEach((edge) => {
        const s = nodes.find((n) => n.id === edge.source);
        const t = nodes.find((n) => n.id === edge.target);
        if (!s || !t) return;

        const isHighlighted = hovered && (hovered.id === s.id || hovered.id === t.id);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(t.x, t.y);
        ctx.strokeStyle = isHighlighted
          ? edge.color + 'cc'
          : edge.color + '30';
        ctx.lineWidth = isHighlighted ? 2.5 : 1.2;
        ctx.stroke();

        if (isHighlighted) {
          const time = Date.now() / 1000;
          const t2 = (Math.sin(time * 3) + 1) / 2;
          const px = s.x + (t.x - s.x) * t2;
          const py = s.y + (t.y - s.y) * t2;
          ctx.beginPath();
          ctx.arc(px, py, 3, 0, Math.PI * 2);
          ctx.fillStyle = edge.color;
          ctx.fill();
        }
      });

      nodes.forEach((node) => {
        const isHovered = hovered?.id === node.id;
        const isConnectedToHovered = hovered && edges.some(
          (e) => (e.source === hovered.id && e.target === node.id) ||
            (e.target === hovered.id && e.source === node.id)
        );
        const dimmed = hovered && !isHovered && !isConnectedToHovered;

        const r = node.radius;
        const opacity = dimmed ? 0.2 : 1;
        const isScanningNode = scanningEmailId === node.id && node.type === 'email';

        if ((isHovered || node.type === 'email') && !dimmed) {
          const gradient = ctx.createRadialGradient(node.x, node.y, r, node.x, node.y, r * 2.5);
          gradient.addColorStop(0, node.color + '40');
          gradient.addColorStop(1, node.color + '00');
          ctx.beginPath();
          ctx.arc(node.x, node.y, r * 2.5, 0, Math.PI * 2);
          ctx.fillStyle = gradient;
          ctx.fill();
        }

        if (node.riskLevel === 'critical' || node.riskLevel === 'high') {
          const riskColor = RISK_COLORS[node.riskLevel];
          ctx.beginPath();
          ctx.arc(node.x, node.y, r + 4, 0, Math.PI * 2);
          ctx.strokeStyle = riskColor + (dimmed ? '30' : 'aa');
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.beginPath();
        ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
        ctx.globalAlpha = opacity;

        if (node.type === 'email') {
          const gradient = ctx.createRadialGradient(node.x - r * 0.3, node.y - r * 0.3, 0, node.x, node.y, r);
          gradient.addColorStop(0, node.color);
          gradient.addColorStop(1, node.color + 'bb');
          ctx.fillStyle = gradient;
        } else {
          ctx.fillStyle = '#1e293b';
        }
        ctx.fill();

        ctx.strokeStyle = node.color + (dimmed ? '40' : 'cc');
        ctx.lineWidth = isHovered ? 3 : 1.5;
        ctx.stroke();
        ctx.globalAlpha = 1;

        ctx.globalAlpha = opacity;
        if (node.type === 'email') {
          if (isScanningNode && scanProgress !== undefined) {
            const progressRingRadius = r + 6;

            ctx.beginPath();
            ctx.arc(node.x, node.y, progressRingRadius, 0, Math.PI * 2);
            ctx.strokeStyle = '#6366f1';
            ctx.lineWidth = 3;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(node.x, node.y, progressRingRadius, -Math.PI / 2, -Math.PI / 2 + (scanProgress / 100) * Math.PI * 2);
            ctx.strokeStyle = '#818cf8';
            ctx.lineWidth = 3;
            ctx.lineCap = 'round';
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 13px Inter, system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`${Math.round(scanProgress)}%`, node.x, node.y);
          } else {
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 14px Inter, system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('✉', node.x, node.y);
          }

          ctx.fillStyle = '#e2e8f0';
          ctx.font = '10px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          const emailLabel = node.label.length > 24 ? node.label.substring(0, 22) + '…' : node.label;
          ctx.fillText(emailLabel, node.x, node.y + r + 6);
        } else {
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '11px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(node.label.length > 12 ? node.label.substring(0, 10) + '…' : node.label, node.x, node.y);
        }
        ctx.globalAlpha = 1;
      });

      ctx.restore();
    };

    const loop = () => {
      // Smooth camera lerp toward target (only for focusOnNode, not wheel/pan)
      if (cameraAnimatingRef.current && cameraTargetRef.current) {
        const cur = cameraRef.current;
        const tgt = cameraTargetRef.current;
        const lerpFactor = 0.1;
        const newPanX = cur.panX + (tgt.panX - cur.panX) * lerpFactor;
        const newPanY = cur.panY + (tgt.panY - cur.panY) * lerpFactor;
        const newZoom = cur.zoom + (tgt.zoom - cur.zoom) * lerpFactor;
        const dx = Math.abs(newPanX - tgt.panX);
        const dy = Math.abs(newPanY - tgt.panY);
        const dz = Math.abs(newZoom - tgt.zoom);
        if (dx < 0.5 && dy < 0.5 && dz < 0.001) {
          // Close enough — snap to target and stop
          cameraRef.current = tgt;
          setCamera(tgt);
          cameraAnimatingRef.current = false;
          cameraTargetRef.current = null;
        } else {
          const next = { panX: newPanX, panY: newPanY, zoom: newZoom };
          cameraRef.current = next;
          setCamera(next);
        }
      }
      simulate();
      draw();
      animFrameRef.current = requestAnimationFrame(loop);
    };

    animFrameRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [canvasRef, simulate, scanningEmailId, scanProgress]);

  const findNodeAt = useCallback((sx: number, sy: number): GraphNode | null => {
    const { x: wx, y: wy } = screenToWorld(sx, sy);
    const nodes = nodesRef.current;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const dx = wx - n.x;
      const dy = wy - n.y;
      if (dx * dx + dy * dy < n.radius * n.radius) return n;
    }
    return null;
  }, [screenToWorld]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onMouseDown = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      mouseDownPosRef.current = { x: sx, y: sy };
      hasDraggedRef.current = false;

      if (e.button === 2) {
        e.preventDefault();
        isPanningRef.current = true;
        lastMouseRef.current = { x: e.clientX, y: e.clientY };
        // Cancel any in-progress camera animation when user starts panning
        cameraAnimatingRef.current = false;
        cameraTargetRef.current = null;
        onNavigate?.();
        return;
      }

      const node = findNodeAt(sx, sy);
      if (node) {
        dragNodeRef.current = node;
        node.pinned = true;
        const { x: wx, y: wy } = screenToWorld(sx, sy);
        offsetRef.current = { x: wx - node.x, y: wy - node.y };
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      const dx = sx - mouseDownPosRef.current.x;
      const dy = sy - mouseDownPosRef.current.y;
      if (Math.sqrt(dx * dx + dy * dy) > 5) {
        hasDraggedRef.current = true;
      }

      if (isPanningRef.current) {
        const dx = e.clientX - lastMouseRef.current.x;
        const dy = e.clientY - lastMouseRef.current.y;
        setCamera(prev => ({
          ...prev,
          panX: prev.panX + dx,
          panY: prev.panY + dy,
        }));
        lastMouseRef.current = { x: e.clientX, y: e.clientY };
      } else if (dragNodeRef.current) {
        const { x: wx, y: wy } = screenToWorld(sx, sy);
        dragNodeRef.current.x = wx - offsetRef.current.x;
        dragNodeRef.current.y = wy - offsetRef.current.y;
        dragNodeRef.current.vx = 0;
        dragNodeRef.current.vy = 0;
      } else {
        const node = findNodeAt(sx, sy);
        hoveredNodeRef.current = node;
        canvas.style.cursor = node ? 'pointer' : 'grab';
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 2) {
        isPanningRef.current = false;
        return;
      }

      if (dragNodeRef.current) {
        dragNodeRef.current.pinned = false;
        dragNodeRef.current = null;
      }
    };

    const onClick = (e: MouseEvent) => {
      if (hasDraggedRef.current) return;

      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const node = findNodeAt(sx, sy);
      if (node && onNodeClick) {
        onNodeClick(node.id, node.type);
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // Cancel any in-progress camera animation when user zooms manually
      cameraAnimatingRef.current = false;
      cameraTargetRef.current = null;
      onNavigate?.();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.08 : 0.92;
      setCamera(prev => {
        const newZoom = Math.max(0.2, Math.min(3, prev.zoom * factor));
        return {
          panX: mx - (mx - prev.panX) * (newZoom / prev.zoom),
          panY: my - (my - prev.panY) * (newZoom / prev.zoom),
          zoom: newZoom,
        };
      });
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    canvas.addEventListener('mousedown', onMouseDown);
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('click', onClick);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', onContextMenu);

    return () => {
      canvas.removeEventListener('mousedown', onMouseDown);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mouseup', onMouseUp);
      canvas.removeEventListener('click', onClick);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onContextMenu);
    };
  }, [canvasRef, findNodeAt, screenToWorld, onNodeClick, onNavigate]);

  const resetView = useCallback(() => {
    setCamera({ panX: 0, panY: 0, zoom: 1 });
  }, []);

  const focusOnNode = useCallback((nodeId: string) => {
    const node = nodesRef.current.find(n => n.id === nodeId);
    if (!node) return false;

    const canvas = canvasRef.current;
    if (!canvas) return false;

    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;

    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const targetZoom = 1.5;

    // Animate toward target instead of snapping
    cameraTargetRef.current = {
      panX: centerX - node.x * targetZoom,
      panY: centerY - node.y * targetZoom,
      zoom: targetZoom,
    };
    cameraAnimatingRef.current = true;

    return true;
  }, [canvasRef]);

  return { resetView, focusOnNode, getNodePosition, worldToScreen };
}
