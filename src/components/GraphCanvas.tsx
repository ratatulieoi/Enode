import { useRef, useCallback, useState, useEffect } from 'react';
import { EmailIdentity, ServiceNode } from '../types';
import { useForceGraph } from '../hooks/useForceGraph';

interface Props {
  emails: EmailIdentity[];
  services: ServiceNode[];
  onSelectService: (id: string) => void;
  onSelectEmail: (id: string) => void;
  isConnected: boolean;
  isScanning: boolean;
  scanProgress: number;
  scanTotal: number;
  onScan: (emailId: string, accountEmail?: string) => void;
  scanningAccount?: string | null;
  scanningEmailId?: string | null;
}

export function GraphCanvas({ 
  emails, 
  services, 
  onSelectService, 
  onSelectEmail,
  isConnected,
  isScanning,
  scanProgress,
  scanTotal,
  onScan,
  scanningAccount,
  scanningEmailId,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  
  const [focusedEmailId, setFocusedEmailId] = useState<string | null>(null);
  const [showScanButton, setShowScanButton] = useState(false);
  const [buttonAnimation, setButtonAnimation] = useState<'hidden' | 'emerging' | 'visible'>('hidden');
  const [buttonScreenPos, setButtonScreenPos] = useState<{x: number, y: number} | null>(null);
  const [focusTrigger, setFocusTrigger] = useState(0);
  
  const progressPercent = scanTotal > 0 ? (scanProgress / scanTotal) * 100 : 0;

  const handleNodeClick = useCallback(
    (nodeId: string, nodeType: 'email' | 'service') => {
      if (nodeType === 'service') {
        onSelectService(nodeId);
        setFocusedEmailId(null);
        setShowScanButton(false);
        setButtonAnimation('hidden');
        setButtonScreenPos(null);
      } else {
        const email = emails.find(e => e.id === nodeId);
        
        onSelectEmail(nodeId);
        
        if (email && isConnected) {
          setFocusedEmailId(nodeId);
          setButtonScreenPos(null);
          setShowScanButton(true);
          setButtonAnimation('hidden');
          setFocusTrigger(t => t + 1);
          
          setTimeout(() => {
            setButtonAnimation('emerging');
            setTimeout(() => {
              setButtonAnimation('visible');
            }, 300);
          }, 500);
        } else {
          setFocusedEmailId(null);
          setShowScanButton(false);
          setButtonAnimation('hidden');
          setButtonScreenPos(null);
        }
      }
    },
    [onSelectService, onSelectEmail, emails, isConnected]
  );

  const dismissScanButton = useCallback(() => {
    setFocusedEmailId(null);
    setShowScanButton(false);
    setButtonAnimation('hidden');
    setButtonScreenPos(null);
  }, []);

  const { resetView, focusOnNode, getNodePosition, worldToScreen } = useForceGraph(
    canvasRef, 
    emails, 
    services, 
    handleNodeClick,
    scanningEmailId || null,
    progressPercent,
    dismissScanButton
  );

  useEffect(() => {
    if (focusedEmailId && focusTrigger > 0) {
      focusOnNode(focusedEmailId);
    }
  }, [focusedEmailId, focusTrigger, focusOnNode]);

  useEffect(() => {
    if (!focusedEmailId) return;
    
    let frameId: number;
    
    const updateButtonPosition = () => {
      const worldPos = getNodePosition(focusedEmailId);
      if (worldPos) {
        const screenPos = worldToScreen(worldPos.x, worldPos.y);
        setButtonScreenPos(screenPos);
      }
      frameId = requestAnimationFrame(updateButtonPosition);
    };
    
    frameId = requestAnimationFrame(updateButtonPosition);
    
    return () => {
      cancelAnimationFrame(frameId);
    };
  }, [focusedEmailId, getNodePosition, worldToScreen]);

  useEffect(() => {
    if (!isScanning && focusedEmailId && showScanButton) {
      setButtonAnimation('visible');
    }
  }, [isScanning, focusedEmailId, showScanButton]);

  const selectedEmail = focusedEmailId ? emails.find(e => e.id === focusedEmailId) : null;
  const canScan = selectedEmail && isConnected;
  const isAlreadyScanned = focusedEmailId
    ? services.some(s => s.emailIds.includes(focusedEmailId))
    : false;

  const handleScanClick = () => {
    if (focusedEmailId && selectedEmail) {
      onScan(focusedEmailId, selectedEmail.email);
    }
    setButtonAnimation('hidden');
  };

  const handleResetView = () => {
    setFocusedEmailId(null);
    setShowScanButton(false);
    setButtonAnimation('hidden');
    setButtonScreenPos(null);
    resetView();
  };

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden">
      <canvas
        ref={canvasRef}
        className="w-full h-full bg-slate-950"
        style={{ display: 'block' }}
      />
      
      <div className="absolute inset-0 pointer-events-none opacity-[0.03]"
        style={{
          backgroundImage: 'radial-gradient(circle, #64748b 1px, transparent 1px)',
          backgroundSize: '30px 30px',
        }}
      />
      
      {buttonScreenPos && canScan && showScanButton && !isScanning && !isAlreadyScanned && (
        <button
          onClick={handleScanClick}
          className="absolute pointer-events-auto bg-indigo-600 hover:bg-indigo-500 text-white text-xs px-5 py-2.5 rounded-full shadow-xl border border-indigo-400/50 font-medium"
          style={{
            left: buttonScreenPos.x,
            top: buttonScreenPos.y,
            transform: `translate(-50%, -50%) translateY(${
              buttonAnimation === 'hidden' ? '0px' : 
              buttonAnimation === 'emerging' ? '-55px' : '-65px'
            }) scale(${buttonAnimation === 'hidden' ? 0 : buttonAnimation === 'emerging' ? 0.8 : 1})`,
            opacity: buttonAnimation === 'hidden' ? 0 : 1,
            transition: buttonAnimation !== 'hidden' ? 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)' : 'none',
          }}
        >
          Scan
        </button>
      )}
      
      {isScanning && scanningAccount && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-indigo-900/90 backdrop-blur text-indigo-200 text-xs px-4 py-2 rounded-full border border-indigo-700/50 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
          <span>Scanning {scanningAccount}...</span>
        </div>
      )}
      
      <div className="absolute bottom-4 right-4 flex gap-2">
        <button
          onClick={handleResetView}
          className="bg-slate-800/80 backdrop-blur text-slate-300 text-xs px-3 py-2 rounded-lg hover:bg-slate-700/80 transition-colors border border-slate-700/50"
        >
          Reset View
        </button>
      </div>
    </div>
  );
}
