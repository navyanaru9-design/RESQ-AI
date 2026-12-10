import React from 'react';

export const SeverityLabel: React.FC<{ severity: string }> = ({ severity }) => {
  const color =
    severity === 'Critical'
      ? 'text-[#C94F45]'
      : severity === 'High'
        ? 'text-[#B37E20]'
        : severity === 'Elevated' || severity === 'Medium'
          ? 'text-[#B96548]'
          : 'text-[#8A7567]';

  return <span className={`font-mono text-xs font-medium ${color}`}>{severity}</span>;
};

export const ConditionLabel: React.FC<{ condition: string }> = ({ condition }) => {
  const color =
    condition === 'Safe' ||
    condition === 'Operational' ||
    condition === 'Available' ||
    condition === 'Delivered' ||
    condition === 'Completed'
      ? 'text-[#5E664C]'
      : condition === 'Blocked' ||
          condition === 'Failed' ||
          condition === 'Depleted' ||
          condition === 'Hold - Unreachable'
        ? 'text-[#C94F45]'
        : condition === 'Restricted' ||
            condition === 'Low Stock' ||
            condition === 'Hold - Shortage' ||
            condition === 'Completed with Warnings' ||
            condition === 'Maintenance'
          ? 'text-[#B37E20]'
          : condition === 'Pending'
            ? 'text-[#8A7567]'
            : 'text-[#B96548]';

  return <span className={`font-mono text-xs font-medium ${color}`}>{condition}</span>;
};

export const SectionHeader: React.FC<{
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}> = ({ title, subtitle, action }) => (
  <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#EBD5C7]">
    <div>
      <h2 className="text-xl font-semibold text-[#39312C] tracking-tight">{title}</h2>
      <p className="text-sm text-[#8A7567] mt-0.5">{subtitle}</p>
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);
