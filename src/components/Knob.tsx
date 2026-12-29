import { useCallback, useRef } from 'react';
import { clamp } from '../audio/theory.ts';

interface KnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  accentColor?: string;
  size?: number;
  format?: (val: number) => string;
  onChange: (val: number) => void;
}

export function Knob({
  label,
  value,
  min,
  max,
  step = 0.01,
  defaultValue,
  accentColor = '#f4c430',
  size = 48,
  format,
  onChange,
}: KnobProps) {
  const dragRef = useRef<{ startY: number; startVal: number } | null>(null);
  const norm = clamp((value - min) / (max - min || 1), 0, 1);

  // Arc from -135 deg to +135 deg (270 deg sweep)
  const startAngle = -135;
  const angle = startAngle + norm * 270;
  const r = 19;
  const cx = 24;
  const cy = 24;

  const polar = (deg: number, radius: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return {
      x: cx + radius * Math.cos(rad),
      y: cy + radius * Math.sin(rad),
    };
  };

  const describeArc = (fromDeg: number, toDeg: number, radius: number) => {
    const p1 = polar(fromDeg, radius);
    const p2 = polar(toDeg, radius);
    const largeArc = Math.abs(toDeg - fromDeg) > 180 ? 1 : 0;
    return `M ${p1.x} ${p1.y} A ${radius} ${radius} 0 ${largeArc} 1 ${p2.x} ${p2.y}`;
  };

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { startY: e.clientY, startVal: value };
    },
    [value]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragRef.current) return;
      const dy = dragRef.current.startY - e.clientY;
      const sensitivity = e.shiftKey ? 0.0022 : 0.006;
      const nextRaw = dragRef.current.startVal + dy * (max - min) * sensitivity;
      const snapped = Math.round(nextRaw / step) * step;
      onChange(clamp(Number(snapped.toFixed(4)), min, max));
    },
    [max, min, onChange, step]
  );

  const handlePointerUp = useCallback(() => {
    dragRef.current = null;
  }, []);

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 1 : -1;
      const mult = e.shiftKey ? 0.01 : 0.04;
      const nextRaw = value + delta * (max - min) * mult;
      const snapped = Math.round(nextRaw / step) * step;
      onChange(clamp(Number(snapped.toFixed(4)), min, max));
    },
    [max, min, onChange, step, value]
  );

  const handleDoubleClick = useCallback(() => {
    if (defaultValue !== undefined) {
      onChange(defaultValue);
    }
  }, [defaultValue, onChange]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const amt = (max - min) * (e.shiftKey ? 0.01 : 0.05);
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
        e.preventDefault();
        onChange(clamp(Number((value + amt).toFixed(4)), min, max));
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
        e.preventDefault();
        onChange(clamp(Number((value - amt).toFixed(4)), min, max));
      }
    },
    [max, min, onChange, value]
  );

  const pointerTip = polar(angle, 14);
  const pointerBase = polar(angle, 6);
  const display = format ? format(value) : value.toFixed(2);

  return (
    <div className="flex flex-col items-center gap-1.5 select-none">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={display}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        onDoubleClick={handleDoubleClick}
        onKeyDown={handleKeyDown}
        className="relative cursor-ns-resize rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 touch-none group"
        style={{ width: size, height: size }}
      >
        <svg viewBox="0 0 48 48" className="w-full h-full overflow-visible">
          {/* Background track arc */}
          <path
            d={describeArc(-135, 135, r)}
            fill="none"
            stroke="rgba(242,238,230,0.14)"
            strokeWidth={2.5}
            strokeLinecap="butt"
          />
          {/* Active value arc */}
          {norm > 0.005 && (
            <path
              d={describeArc(-135, angle, r)}
              fill="none"
              stroke={accentColor}
              strokeWidth={2.8}
              strokeLinecap="butt"
            />
          )}
          {/* Inner dial cap */}
          <circle
            cx={cx}
            cy={cy}
            r={13.5}
            fill="#18181c"
            stroke="rgba(242,238,230,0.14)"
            strokeWidth={1}
            className="transition-colors duration-150 group-hover:stroke-[#f2eee6]/40"
          />
          {/* Crisp pointer line */}
          <line
            x1={pointerBase.x}
            y1={pointerBase.y}
            x2={pointerTip.x}
            y2={pointerTip.y}
            stroke="#f2eee6"
            strokeWidth={2}
            strokeLinecap="round"
          />
        </svg>
      </div>
      <div className="flex flex-col items-center leading-none gap-0.5">
        <span className="text-[11px] font-medium text-[#f2eee6]/70 whitespace-nowrap">
          {label}
        </span>
        <span className="text-[10.5px] font-mono-tabular text-[#f2eee6]/90 whitespace-nowrap">
          {display}
        </span>
      </div>
    </div>
  );
}
