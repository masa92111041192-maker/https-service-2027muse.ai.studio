import { ArrowRight } from 'lucide-react';
import { getEngineAvailability } from '../services/engineContracts';
import type { RaceData, ScreenId } from '../types/racing';
import { ReplayPanel } from '../components/ReplayPanel';

interface SimulationViewProps {
  activeRace: RaceData | null;
  onNavigate: (screen: ScreenId) => void;
}

export function SimulationView({ activeRace, onNavigate }: SimulationViewProps) {
  const engines = getEngineAvailability();

  const courseLabel = activeRace
    ? `${activeRace.venue} 芝${activeRace.distance}m（${activeRace.direction}・${activeRace.courseLayout}）`
    : 'レース未選択';

  return (
    <div className="space-y-5 md:space-y-6">
      <div>
        <h2 className="hidden md:block text-[26px] font-bold tracking-tight text-[#1A221E]">
          シミュレーション結果
        </h2>
        <p className="text-[14px] md:text-[15px] text-[#4A5751] mt-0 md:mt-1 leading-relaxed">
          隊列シミュレーションの結果とレースアニメーションを今後表示する専用画面です。
        </p>
      </div>

      {activeRace && <ReplayPanel key={activeRace.id} race={activeRace} />}

      {/* Schematic Track Canvas Placeholder (No Fake Horse Positions) */}
      <section className="bg-white rounded-2xl border border-[#DFE4DF] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#ECEFE9] flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[16px] font-bold text-[#1A221E]">{courseLabel}</p>
            <p className="text-[13px] text-[#5C6963]">
              アニメーション描画エリア（次フェーズで実装予定）
            </p>
          </div>
          <span className="text-[13px] font-mono tabular-nums text-[#4A5751]">
            {activeRace ? `出走登録 ${activeRace.entries.length}頭` : '0頭'}
          </span>
        </div>

        <div className="p-5 md:p-8 bg-[#F5F6F4]">
          <div className="max-w-2xl mx-auto">
            {activeRace?.direction === '直線' ? (
              <svg
                viewBox="0 0 640 180"
                className="w-full h-auto"
                role="img"
                aria-label="直線芝コースの模式図"
              >
                <rect x="24" y="42" width="592" height="96" rx="14" fill="#DCE9E0" stroke="#1B5E3C" strokeWidth="2.5" />
                <line x1="64" y1="90" x2="576" y2="90" stroke="#1B5E3C" strokeOpacity="0.28" strokeDasharray="8 8" strokeWidth="1.5" />
                <line x1="560" y1="42" x2="560" y2="138" stroke="#1A221E" strokeWidth="2" strokeDasharray="4 4" />
                <text x="320" y="96" textAnchor="middle" fill="#14482E" fontSize="15" fontWeight="700">
                  芝直線コース描画エリア（準備中）
                </text>
              </svg>
            ) : (
              <svg
                viewBox="0 0 640 280"
                className="w-full h-auto"
                role="img"
                aria-label="周回芝コースの模式図"
              >
                {/* Outer turf oval */}
                <rect
                  x="36"
                  y="32"
                  width="568"
                  height="216"
                  rx="108"
                  fill="#DCE9E0"
                  stroke="#1B5E3C"
                  strokeWidth="3"
                />
                {/* Inner turf boundary */}
                <rect
                  x="104"
                  y="88"
                  width="432"
                  height="104"
                  rx="52"
                  fill="#F5F6F4"
                  stroke="#1B5E3C"
                  strokeOpacity="0.55"
                  strokeWidth="2"
                />
                {/* Center note */}
                <text x="320" y="136" textAnchor="middle" fill="#1A221E" fontSize="15" fontWeight="700">
                  レースアニメーション描画エリア
                </text>
                <text x="320" y="159" textAnchor="middle" fill="#5C6963" fontSize="13">
                  {activeRace ? `${activeRace.venue}・${activeRace.direction}回り / ${activeRace.distance}m` : 'コース未選択'}
                </text>
              </svg>
            )}
          </div>
        </div>
      </section>

      {/* Planned Timeline Details */}
      <section className="bg-white rounded-2xl border border-[#DFE4DF] p-5 md:p-6 space-y-4">
        <h3 className="text-[17px] font-bold text-[#1A221E]">実装予定のシミュレーション項目</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="p-4 rounded-xl bg-[#F5F6F4]">
            <p className="text-[15px] font-bold text-[#1A221E]">序盤の隊列</p>
            <p className="mt-1 text-[13px] text-[#5C6963]">スタート後〜1コーナーの位置取り表示</p>
          </div>
          <div className="p-4 rounded-xl bg-[#F5F6F4]">
            <p className="text-[15px] font-bold text-[#1A221E]">道中のラップ・進出</p>
            <p className="mt-1 text-[13px] text-[#5C6963]">捲りや進出タイミングの可視化</p>
          </div>
          <div className="p-4 rounded-xl bg-[#F5F6F4]">
            <p className="text-[15px] font-bold text-[#1A221E]">再生アニメーション</p>
            <p className="mt-1 text-[13px] text-[#5C6963]">
              状態：{engines.animationRendererReady ? '利用可能' : '未実装（準備中）'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('horses')}
            className="inline-flex items-center gap-1.5 min-h-[46px] px-5 rounded-xl bg-[#1B5E3C] text-white text-[14px] font-bold hover:bg-[#14482E] cursor-pointer"
          >
            馬プロフィールを準備する
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('race')}
            className="inline-flex items-center gap-1.5 min-h-[46px] px-5 rounded-xl border border-[#CBD2CC] bg-white text-[#1A221E] text-[14px] font-medium hover:bg-[#ECEFE9] cursor-pointer"
          >
            レースデータを確認
          </button>
        </div>
      </section>
    </div>
  );
}
