import { TabId } from '../types/okey';
import { speakLinkWelcome, unlockAudioAndSpeech } from '../utils/audio';

interface TopTabsProps {
  activeTab: TabId;
  onChange: (tab: TabId) => void;
}

const TABS: { id: TabId; label: string }[] = [
  { id: 'yayin', label: 'Yayın' },
  { id: 'link', label: 'Link' },
  { id: 'bekleme', label: 'Bekleme' },
  { id: 'oyun', label: 'Oyun' },
];

export function TopTabs({ activeTab, onChange }: TopTabsProps) {
  return (
    <nav
      aria-label="Sekmeler"
      className="relative z-20 w-full px-3 pt-2.5 pb-1 shrink-0"
    >
      {/* Dark crimson bar with 4 tabs, selected tab is yellow */}
      <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-gradient-to-b from-[#6d0d18] via-[#4e0710] to-[#36040a] border border-amber-400/55 p-1 shadow-[0_6px_16px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,210,180,0.2)]">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                unlockAudioAndSpeech();
                if (tab.id === 'link') {
                  speakLinkWelcome(true);
                }
                onChange(tab.id);
              }}
              className={`min-h-[36px] rounded-lg font-display text-[13px] font-extrabold tracking-wide transition-all cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-500 text-[#211002] shadow-[0_2px_10px_rgba(250,204,21,0.55)]'
                  : 'text-amber-50/90 hover:text-yellow-200 hover:bg-white/10'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
