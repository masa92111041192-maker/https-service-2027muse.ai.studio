import React from 'react';
import { BarChart3, ClipboardList, Flag, Home, ListChecks, Plus } from 'lucide-react';
import type { ScreenId } from '../types/racing';

interface NavItem {
  id: ScreenId;
  mobileLabel: string;
  desktopLabel: string;
  pageTitle: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'home', mobileLabel: 'ホーム', desktopLabel: 'ホーム', pageTitle: '芝展開シミュレーター', icon: Home },
  { id: 'horses', mobileLabel: '馬管理', desktopLabel: '馬プロフィール', pageTitle: '馬プロフィール管理', icon: ListChecks },
  { id: 'race', mobileLabel: 'レース', desktopLabel: 'レース入力', pageTitle: 'レースデータ入力', icon: ClipboardList },
  { id: 'analysis', mobileLabel: '分析', desktopLabel: '展開分析', pageTitle: '展開分析', icon: BarChart3 },
  { id: 'simulation', mobileLabel: '結果', desktopLabel: '結果', pageTitle: 'シミュレーション結果', icon: Flag },
];

interface LayoutProps {
  activeScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  onQuickAddHorse: () => void;
  children: React.ReactNode;
}

export function Layout({
  activeScreen,
  onNavigate,
  onQuickAddHorse,
  children,
}: LayoutProps) {
  const currentNav = NAV_ITEMS.find((item) => item.id === activeScreen) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#F5F6F4] text-[#1A221E] flex flex-col">
      {/* Desktop Top Navigation — clean 3-zone contract */}
      <header className="hidden md:flex sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-[#DFE4DF]">
        <div className="w-full max-w-6xl mx-auto px-6 lg:px-8 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="text-lg font-bold tracking-tight text-[#1A221E] hover:text-[#1B5E3C] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B5E3C]/40 rounded"
          >
            芝展開シミュレーター
          </button>

          <nav aria-label="メインナビゲーション" className="flex items-center gap-6 lg:gap-8">
            {NAV_ITEMS.map((item) => {
              const isActive = item.id === activeScreen;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative py-2 text-[15px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B5E3C]/40 rounded ${
                    isActive
                      ? 'text-[#1B5E3C] font-bold'
                      : 'text-[#4A5751] hover:text-[#1A221E]'
                  }`}
                >
                  {item.desktopLabel}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 -bottom-[17px] h-[2px] bg-[#1B5E3C]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onQuickAddHorse}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#1B5E3C] text-white text-sm font-medium hover:bg-[#14482E] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B5E3C]/50"
            >
              <Plus className="w-4 h-4 shrink-0" />
              馬を登録
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Top App Bar (52px) */}
      <header className="md:hidden sticky top-0 z-30 h-[52px] pt-safe bg-white/95 backdrop-blur-md border-b border-[#DFE4DF] px-4 flex items-center justify-between gap-3">
        <h1 className="text-[17px] font-bold tracking-tight text-[#1A221E] truncate">
          {currentNav.pageTitle}
        </h1>
        {activeScreen === 'horses' && (
          <button
            type="button"
            onClick={onQuickAddHorse}
            aria-label="新しい馬を登録"
            className="inline-flex items-center gap-1 min-h-[40px] px-3 rounded-lg bg-[#1B5E3C] text-white text-[13px] font-medium hover:bg-[#14482E] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            登録
          </button>
        )}
      </header>

      {/* Main Content Canvas */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-6 lg:px-8 pt-4 pb-24 md:py-8">
        {children}
      </main>

      {/* Mobile Fixed Bottom Tab Bar (60px + safe area) */}
      <nav
        aria-label="ボトムナビゲーション"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#DFE4DF] pb-safe"
      >
        <div className="grid grid-cols-5 h-[60px] items-stretch">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeScreen;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:bg-[#EAF2ED] ${
                  isActive ? 'text-[#1B5E3C]' : 'text-[#5C6963] hover:text-[#1A221E]'
                }`}
              >
                <Icon
                  className="w-[21px] h-[21px] shrink-0"
                  strokeWidth={isActive ? 2.4 : 1.8}
                />
                <span
                  className={`text-[11px] leading-tight whitespace-nowrap ${
                    isActive ? 'font-bold' : 'font-medium'
                  }`}
                >
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
