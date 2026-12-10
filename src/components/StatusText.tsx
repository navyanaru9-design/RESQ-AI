import React from 'react';

export const SeverityLabel: React.FC<{ severity: string }> = ({ severity }) => {
  const color =
    severity === 'Critical'
      ? 'text-red-400'
      : severity === 'High'
        ? 'text-amber-400'
        : severity === 'Elevated' || severity === 'Medium'
          ? 'text-sky-400'
          : 'text-slate-300';

  return <span className={`font-mono text-xs font-medium ${color}`}>{severity}</span>;
};

export const ConditionLabel: React.FC<{ condition: string }> = ({ condition }) => {
  const color =
    condition === 'Safe' ||
    condition === 'Operational' ||
    condition === 'Available' ||
    condition === 'Delivered' ||
    condition === 'Completed'
      ? 'text-emerald-400'
      : condition === 'Blocked' ||
          condition === 'Failed' ||
          condition === 'Depleted' ||
          condition === 'Hold - Unreachable'
        ? 'text-red-400'
        : condition === 'Restricted' ||
            condition === 'Low Stock' ||
            condition === 'Hold - Shortage' ||
            condition === 'Completed with Warnings' ||
            condition === 'Maintenance'
          ? 'text-amber-400'
          : condition === 'Pending'
            ? 'text-slate-400'
            : 'text-sky-400';

  return <span className={`font-mono text-xs font-medium ${color}`}>{condition}</span>;
};

export const SectionHeader: React.FC<{
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}> = ({ title, subtitle, action }) => (
  <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#233042]">
    <div>
      <h2 className="text-xl font-semibold text-slate-100 tracking-tight">{title}</h2>
      <p className="text-sm text-slate-400 mt-0.5">{subtitle}</p>
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);
