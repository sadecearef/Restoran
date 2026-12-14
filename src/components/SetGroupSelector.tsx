import React from 'react';
import { playTapSound } from '../lib/feedback';
import { SetGroupInfo } from '../lib/setGroups';

interface SetGroupSelectorProps {
  groups: SetGroupInfo[];
  totalCount: number;
  selectedGroup: string;
  onSelectGroup: (group: string) => void;
}

export const SetGroupSelector: React.FC<SetGroupSelectorProps> = ({
  groups,
  totalCount,
  selectedGroup,
  onSelectGroup,
}) => {
  if (groups.length === 0) return null;

  return (
    <div
      className="no-scrollbar -mx-3 flex items-center gap-1.5 overflow-x-auto px-3 pb-0.5"
      role="tablist"
      aria-label="Set seçimləri"
    >
      <button
        type="button"
        role="tab"
        aria-selected={selectedGroup === 'hamisi'}
        onClick={() => {
          playTapSound();
          onSelectGroup('hamisi');
        }}
        className={`inline-flex h-8.5 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 text-[11.5px] font-semibold transition-all active:scale-95 ${
          selectedGroup === 'hamisi'
            ? 'border-[#F1D58E] bg-gradient-to-r from-[#E6C77E] to-[#BE9042] text-[#110E0A] shadow-sm'
            : 'border-[#D4AF66]/25 bg-[#14110D] text-[#D8CFC2] hover:border-[#D4AF66]/60'
        }`}
      >
        <span>Hamısı</span>
        <span
          className={`rounded px-1 py-[1px] font-mono text-[10px] font-bold tabular-nums ${
            selectedGroup === 'hamisi'
              ? 'bg-[#110E0A]/15 text-[#110E0A]'
              : 'bg-[#D4AF66]/14 text-[#E4C27A]'
          }`}
        >
          {totalCount}
        </span>
      </button>

      {groups.map((group) => {
        const isActive = selectedGroup === group.name;
        return (
          <button
            key={group.name}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => {
              playTapSound();
              onSelectGroup(group.name);
            }}
            className={`inline-flex h-8.5 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 text-[11.5px] font-semibold transition-all active:scale-95 ${
              isActive
                ? 'border-[#F1D58E] bg-gradient-to-r from-[#E6C77E] to-[#BE9042] text-[#110E0A] shadow-sm'
                : 'border-[#D4AF66]/25 bg-[#14110D] text-[#D8CFC2] hover:border-[#D4AF66]/60'
            }`}
          >
            <span>{group.name}</span>
            <span
              className={`rounded px-1 py-[1px] font-mono text-[10px] font-bold tabular-nums ${
                isActive
                  ? 'bg-[#110E0A]/15 text-[#110E0A]'
                  : 'bg-[#D4AF66]/14 text-[#E4C27A]'
              }`}
            >
              {group.count}
            </span>
          </button>
        );
      })}
    </div>
  );
};
