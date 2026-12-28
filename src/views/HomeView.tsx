import { useState, type ComponentType } from 'react';
import { ArrowRight, BarChart3, ClipboardList, Flag, ListChecks, Plus } from 'lucide-react';
import type { HorseProfile, RaceData, ScreenId } from '../types/racing';
import { formatDateTimeJa } from '../utils/id';

const HERO_IMAGE_PATH = '/src/assets/images/turf_course_morning_1798378005948.jpg';

interface HomeViewProps {
  horses: HorseProfile[];
  races: RaceData[];
  activeRace: RaceData | null;
  hasRaceDraft?: boolean;
  onNavigate: (screen: ScreenId) => void;
  onAddHorse: () => void;
  onEditHorse: (horse: HorseProfile) => void;
}

export function HomeView({
  horses,
  races,
  activeRace,
  hasRaceDraft = false,
  onNavigate,
  onAddHorse,
  onEditHorse,
}: HomeViewProps) {
  const [heroImageFailed, setHeroImageFailed] = useState(false);

  const recentHorses = [...horses]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 5);

  const modules: Array<{
    id: ScreenId;
    title: string;
    description: string;
    meta: string;
    icon: ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'horses',
      title: '馬プロフィール管理',
      description: '馬名・脚質・スタートダッシュ・タイプ・メモの登録、検索、CSV保存・復元。',
      meta: `${horses.length}頭 登録済み`,
      icon: ListChecks,
    },
    {
      id: 'race',
      title: 'レースデータ入力',
      description: '競馬場・距離・馬場状態・出走馬の枠番と馬番を整理して保存。',
      meta: races.length > 0 ? `${races.length}レース 保存済み` : '未登録',
      icon: ClipboardList,
    },
    {
      id: 'analysis',
      title: '展開分析',
      description: 'プログラムによる隊列計算とAI分析を今後接続する専用画面。',
      meta: '次フェーズで実装予定',
      icon: BarChart3,
    },
    {
      id: 'simulation',
      title: 'シミュレーション結果',
      description: 'コース図上の隊列推移やレースアニメーションを表示する専用画面。',
      meta: '次フェーズで実装予定',
      icon: Flag,
    },
  ];

  return (
    <div className="space-y-6 md:space-y-8">
      {hasRaceDraft && (
        <section className="bg-[#EAF2ED] border border-[#C6DFCF] rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[15px] font-bold text-[#14482E]">
              入力途中のレースデータがあります
            </p>
            <p className="text-[13px] text-[#355B46] leading-relaxed">
              自動保存されている下書きからそのまま続きを編集できます。
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('race')}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#1B5E3C] text-white text-[14px] font-bold hover:bg-[#14482E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            続きを開く
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      )}

      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[#DFE4DF] bg-[#163426] min-h-[220px] md:min-h-[270px] flex items-end">
        {!heroImageFailed ? (
          <img
            src={HERO_IMAGE_PATH}
            alt="朝霧のJRA芝コース"
            referrerPolicy="no-referrer"
            onError={() => setHeroImageFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-[#1B5E3C] via-[#163D2A] to-[#0F241A]"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0E1A14]/90 via-[#0E1A14]/45 to-[#0E1A14]/15"
        />

        <div className="relative z-10 w-full p-5 md:p-8 flex flex-col md:flex-row md:items-end md:justify-between gap-5">
          <div className="max-w-xl">
            <p className="text-[13px] font-medium text-white/85 tracking-wide">
              JRA芝レース専用
            </p>
            <h2 className="mt-1.5 text-[24px] md:text-[32px] font-bold text-white leading-tight text-balance">
              展開シミュレーションと馬データ管理
            </h2>
            <p className="mt-2 text-[14px] md:text-[15px] text-white/90 leading-relaxed">
              出走予定馬の脚質やスタート傾向を蓄積し、今後の隊列計算・AI分析・アニメーションに備えるワークスペースです。
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onAddHorse}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-white text-[#14482E] text-[15px] font-bold hover:bg-[#EAF2ED] active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              馬を登録する
            </button>
            <button
              type="button"
              onClick={() => onNavigate('horses')}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-[#1A221E]/60 border border-white/30 text-white text-[15px] font-medium backdrop-blur-sm hover:bg-[#1A221E]/80 transition-all whitespace-nowrap cursor-pointer"
            >
              一覧を見る
            </button>
          </div>
        </div>
      </section>

      {/* Summary Strip */}
      <section aria-label="保存データ概要" className="grid grid-cols-3 gap-3 md:gap-4">
        <div className="bg-white rounded-2xl border border-[#DFE4DF] p-4 md:p-5">
          <p className="text-[12px] md:text-[13px] font-medium text-[#5C6963]">登録馬数</p>
          <p className="mt-1.5 font-mono tabular-nums text-[24px] md:text-[30px] font-semibold text-[#1A221E] leading-none">
            {horses.length}
            <span className="ml-1 font-sans text-[13px] md:text-[14px] font-normal text-[#5C6963]">頭</span>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#DFE4DF] p-4 md:p-5">
          <p className="text-[12px] md:text-[13px] font-medium text-[#5C6963]">保存レース</p>
          <p className="mt-1.5 font-mono tabular-nums text-[24px] md:text-[30px] font-semibold text-[#1A221E] leading-none">
            {races.length}
            <span className="ml-1 font-sans text-[13px] md:text-[14px] font-normal text-[#5C6963]">件</span>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#DFE4DF] p-4 md:p-5">
          <p className="text-[12px] md:text-[13px] font-medium text-[#5C6963]">編成中の出走</p>
          <p className="mt-1.5 font-mono tabular-nums text-[24px] md:text-[30px] font-semibold text-[#1A221E] leading-none">
            {activeRace ? activeRace.entries.length : 0}
            <span className="ml-1 font-sans text-[13px] md:text-[14px] font-normal text-[#5C6963]">頭</span>
          </p>
        </div>
      </section>

      {/* Main Navigation Grid + Recent Horses */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 space-y-3">
          <h3 className="text-[17px] font-bold text-[#1A221E] px-1">機能メニュー</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
            {modules.map((mod) => {
              const Icon = mod.icon;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => onNavigate(mod.id)}
                  className="group text-left bg-white rounded-2xl border border-[#DFE4DF] p-5 hover:border-[#1B5E3C]/50 active:scale-[0.99] transition-all flex flex-col justify-between min-h-[146px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B5E3C]/40"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="w-10 h-10 rounded-xl bg-[#EAF2ED] text-[#1B5E3C] flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5" />
                      </span>
                      <ArrowRight className="w-4 h-4 text-[#809089] group-hover:text-[#1B5E3C] group-hover:translate-x-0.5 transition-all" />
                    </div>
                    <h4 className="mt-3.5 text-[16px] font-bold text-[#1A221E]">{mod.title}</h4>
                    <p className="mt-1.5 text-[14px] text-[#4A5751] leading-relaxed">
                      {mod.description}
                    </p>
                  </div>
                  <p className="mt-3 text-[12px] font-medium text-[#68756F] tabular-nums">
                    {mod.meta}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-[17px] font-bold text-[#1A221E]">最近更新した馬</h3>
            {horses.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('horses')}
                className="text-[13px] font-medium text-[#1B5E3C] hover:underline min-h-[36px] px-1 cursor-pointer"
              >
                すべて表示
              </button>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-[#DFE4DF] overflow-hidden">
            {recentHorses.length === 0 ? (
              <div className="p-6 text-center">
                <p className="text-[15px] font-bold text-[#1A221E]">まだ馬が登録されていません</p>
                <p className="mt-2 text-[14px] text-[#5C6963] leading-relaxed">
                  馬名・脚質・スタートダッシュ・タイプを登録すると、ブラウザ内に自動保存されます。
                </p>
                <button
                  type="button"
                  onClick={onAddHorse}
                  className="mt-5 inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-[#1B5E3C] text-white text-[14px] font-medium hover:bg-[#14482E] transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  最初の馬を登録
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-[#ECEFE9]">
                {recentHorses.map((horse) => {
                  const summaryParts = [
                    horse.runningStyle || '脚質未設定',
              horse.moveType,
                    horse.startDash || 'スタート未設定',
                    horse.horseType || 'タイプ未設定',
                  ].filter(Boolean);
                  return (
                    <li key={horse.id}>
                      <button
                        type="button"
                        onClick={() => onEditHorse(horse)}
                        className="w-full text-left px-5 py-4 min-h-[68px] hover:bg-[#F7F9F7] transition-colors cursor-pointer flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-[16px] font-bold text-[#1A221E] truncate">
                            {horse.name}
                          </p>
                          <p className="mt-1 text-[13px] text-[#4A5751] truncate">
                            {summaryParts.join(' · ')}
                          </p>
                        </div>
                        <span className="text-[12px] font-mono tabular-nums text-[#68756F] shrink-0">
                          {formatDateTimeJa(horse.updatedAt).slice(5, 10)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
