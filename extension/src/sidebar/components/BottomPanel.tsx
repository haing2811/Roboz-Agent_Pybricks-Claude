import React, { useState, useRef, useEffect, useCallback } from 'react';

interface BottomPanelProps {
  children: React.ReactNode;
  defaultHeight?: number;
  minHeight?: number;
  maxHeight?: number;
}

export const BottomPanel: React.FC<BottomPanelProps> = ({
  children,
  defaultHeight = 120,
  minHeight = 80,
  maxHeight = 400,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [height, setHeight] = useState(defaultHeight);
  const [isResizing, setIsResizing] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const startY = useRef(0);
  const startHeight = useRef(0);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (collapsed) return;
    setIsResizing(true);
    startY.current = e.clientY;
    startHeight.current = height;
  }, [collapsed, height]);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isResizing) return;
    const delta = startY.current - e.clientY;
    const newHeight = Math.min(Math.max(startHeight.current + delta, minHeight), maxHeight);
    setHeight(newHeight);
  }, [isResizing, minHeight, maxHeight]);

  const handleMouseUp = useCallback(() => {
    setIsResizing(false);
  }, []);

  useEffect(() => {
    if (isResizing) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      return () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isResizing, handleMouseMove, handleMouseUp]);

  return (
    <div
      ref={panelRef}
      className="bottom-panel"
      style={{
        height: collapsed ? '26px' : `${height}px`,
        transition: isResizing ? 'none' : 'height 0.2s ease',
      }}
    >
      {/* Resize Handle */}
      <div
        className="resize-handle"
        onMouseDown={handleMouseDown}
        title="Drag to resize"
      />
      {/* Collapse Toggle */}
      <button
        className="collapse-toggle"
        onClick={() => setCollapsed(!collapsed)}
        title={collapsed ? 'Expand' : 'Collapse'}
      >
        {collapsed ? '▲' : '▼'}
      </button>
      {/* Panel Content */}
      <div className="bottom-panel-content" style={{ display: collapsed ? 'none' : 'flex' }}>
        {children}
      </div>
    </div>
  );
};
