import React, { useId, useState } from 'react';

interface SeriesPoint {
  label: string;
  value: number;
  secondary?: number;
}

export function AreaMetricChart({
  title,
  subtitle,
  data,
  valuePrefix = '',
  primaryLabel = 'Primary',
  secondaryLabel,
  primaryColor = '#0866FF',
}: {
  title: string;
  subtitle?: string;
  data: SeriesPoint[];
  valuePrefix?: string;
  primaryLabel?: string;
  secondaryLabel?: string;
  primaryColor?: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const gradId = useId().replace(/:/g, '');
  const width = 640;
  const height = 216;
  const pad = { top: 18, right: 16, bottom: 28, left: 48 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  if (!data.length) {
    return (
      <div className="fb-card p-5">
        <div className="text-[16px] font-bold text-[#050505]">{title}</div>
        {subtitle && <p className="mt-0.5 text-[13px] text-[#65676B]">{subtitle}</p>}
        <div className="mt-4 flex h-44 items-center justify-center rounded-lg border border-dashed border-[#CED0D4] bg-[#F0F2F5]/50 text-[13px] text-[#65676B]">
          No recorded metrics yet for this date window.
        </div>
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(Number(d.value || 0), Number(d.secondary || 0)))
  );

  const xAt = (i: number) =>
    data.length === 1 ? pad.left + innerW / 2 : pad.left + (i / (data.length - 1)) * innerW;
  const yAt = (v: number) => pad.top + innerH - (v / maxVal) * innerH;

  const linePath = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(Number(d.value || 0)).toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${xAt(data.length - 1).toFixed(1)} ${(pad.top + innerH).toFixed(1)} L ${xAt(0).toFixed(1)} ${(pad.top + innerH).toFixed(1)} Z`;

  const secPath =
    secondaryLabel && data.some((d) => d.secondary !== undefined)
      ? data
          .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(Number(d.secondary || 0)).toFixed(1)}`)
          .join(' ')
      : null;

  const activePoint = hoverIdx !== null ? data[hoverIdx] : data[data.length - 1];

  return (
    <div className="fb-card p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-[16px] font-bold text-[#050505]">{title}</h3>
          {subtitle && <p className="text-[13px] text-[#65676B]">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[13px] tabular-nums">
          <span className="font-semibold" style={{ color: primaryColor }}>
            {primaryLabel}: {valuePrefix}
            {Number(activePoint.value || 0).toLocaleString()}
          </span>
          {secondaryLabel && activePoint.secondary !== undefined && (
            <span className="font-medium text-[#65676B]">
              {secondaryLabel}: {valuePrefix}
              {Number(activePoint.secondary || 0).toLocaleString()}
            </span>
          )}
          <span className="text-[#65676B]">{activePoint.label}</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={primaryColor} stopOpacity="0.18" />
            <stop offset="100%" stopColor={primaryColor} stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((tFrac) => {
          const y = pad.top + innerH * (1 - tFrac);
          const tickVal = Math.round(maxVal * tFrac);
          return (
            <g key={tFrac}>
              <line x1={pad.left} y1={y} x2={width - pad.right} y2={y} stroke="#E4E6EB" strokeDasharray="3 3" />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" className="fill-[#65676B] text-[10px] font-mono">
                {valuePrefix}
                {tickVal >= 1000 ? `${(tickVal / 1000).toFixed(1)}k` : tickVal}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill={`url(#${gradId})`} />
        <path d={linePath} fill="none" stroke={primaryColor} strokeWidth="2.4" strokeLinejoin="round" />
        {secPath && <path d={secPath} fill="none" stroke="#65676B" strokeWidth="1.8" strokeDasharray="4 3" />}

        {data.map((d, i) => {
          const cx = xAt(i);
          const cy = yAt(Number(d.value || 0));
          return (
            <g key={d.label + i}>
              <circle
                cx={cx}
                cy={cy}
                r={hoverIdx === i ? 5 : 3.2}
                fill={hoverIdx === i ? primaryColor : '#FFFFFF'}
                stroke={primaryColor}
                strokeWidth="2"
              />
              <rect
                x={cx - 18}
                y={pad.top}
                width={36}
                height={innerH + 20}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              />
              {(i === 0 || i === data.length - 1 || data.length <= 7 || i % 2 === 0) && (
                <text x={cx} y={height - 6} textAnchor="middle" className="fill-[#65676B] text-[10px] font-mono">
                  {d.label.length >= 10 ? d.label.slice(5) : d.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function BarComparisonChart({
  title,
  subtitle,
  items,
  valuePrefix = '$',
  barColor = '#0866FF',
}: {
  title: string;
  subtitle?: string;
  items: { label: string; value: number; meta?: string }[];
  valuePrefix?: string;
  barColor?: string;
}) {
  const maxVal = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="fb-card p-5">
      <div className="mb-4">
        <h3 className="text-[16px] font-bold text-[#050505]">{title}</h3>
        {subtitle && <p className="text-[13px] text-[#65676B]">{subtitle}</p>}
      </div>
      <div className="space-y-3.5">
        {items.map((item) => {
          const pct = item.value <= 0 ? 0 : Math.max(4, Math.round((item.value / maxVal) * 100));
          return (
            <div key={item.label}>
              <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[13px]">
                <div className="min-w-0 truncate">
                  <span className="font-semibold text-[#050505]">{item.label}</span>
                  {item.meta && <span className="ml-1.5 text-[12px] text-[#65676B]">· {item.meta}</span>}
                </div>
                <span className="font-semibold text-[#050505] tabular-nums shrink-0">
                  {valuePrefix}
                  {item.value.toLocaleString(undefined, {
                    minimumFractionDigits: valuePrefix === '$' ? 2 : 0,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F0F2F5]">
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{ width: `${pct}%`, backgroundColor: barColor }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
