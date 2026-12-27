import { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { getEngineAvailability } from '../services/engineContracts';
import type { HorseProfile, RaceData, ScreenId } from '../types/racing';

interface AnalysisViewProps {
  horses: HorseProfile[];
  activeRace: RaceData | null;
  onNavigate: (screen: ScreenId) => void;
}

export function AnalysisView({ horses, activeRace, onNavigate }: AnalysisViewProps) {
  const engines = getEngineAvailability();

  const styleBreakdown = useMemo(() => {
    const source = activeRace && activeRace.entries.length > 0
      ? activeRace.entries.map((e) => e.runningStyleSnapshot.trim() || '未設定')
      : horses.map((h) => h.runningStyle.trim() || '未設定');

    const counts = new Map<string, number>();
    for (const label of source) {
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return {
      total: source.length,
      scope: activeRace && activeRace.entries.length > 0 ? '選択中レースの出走馬' : '登録済み馬プロフィール全体',
      rows: Array.from(counts.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [activeRace, horses]);

  return (
    <div className="space-y-5 md:space-y-6">
      <div>
        <h2 className="hidden md:block text-[26px] font-bold tracking-tight text-[#1A221E]">
          展開分析
        </h2>
        <p className="text-[14px] md:text-[15px] text-[#4A5751] mt-0 md:mt-1 leading-relaxed">
          プログラムによる隊列計算とAIによる展開分析を今後組み込むための専用画面です。
        </p>
      </div>

      {/* Phase Notice */}
      <section className="bg-white rounded-2xl border border-[#DFE4DF] p-5 md:p-6 space-y-4">
        <div>
          <h3 className="text-[18px] font-bold text-[#1A221E]">分析エンジンは次フェーズで実装予定</h3>
          <p className="mt-2 text-[15px] text-[#4A5751] leading-relaxed">
            今回の開発範囲では基本画面と馬プロフィール管理を先行して完成させています。予測ロジックやAIコメントはまだ実行されません。
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div className="p-4 rounded-xl bg-[#F5F6F4] border border-[#E2E6E2]">
            <p className="text-[15px] font-bold text-[#1A221E]">隊列計算プログラム</p>
            <p className="mt-1 text-[13px] text-[#5C6963]">
              状態：{engines.formationEngineReady ? '利用可能' : '未実装（準備中）'}
            </p>
            <p className="mt-1.5 text-[14px] text-[#4A5751] leading-relaxed">
              枠順・スタートダッシュ・脚質データをもとに序盤から直線の位置取りを算出します。
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#F5F6F4] border border-[#E2E6E2]">
            <p className="text-[15px] font-bold text-[#1A221E]">AI展開分析モジュール</p>
            <p className="mt-1 text-[13px] text-[#5C6963]">
              状態：{engines.aiAnalyzerReady ? '利用可能' : '未実装（準備中）'}
            </p>
            <p className="mt-1.5 text-[14px] text-[#4A5751] leading-relaxed">
              ペース想定や隊列の傾向、各馬のメモを踏まえた展開コメント生成を接続します。
            </p>
          </div>
        </div>
      </section>

      {/* Current Input Data Readiness (Factual Counts Only) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white rounded-2xl border border-[#DFE4DF] p-5 space-y-4">
          <h3 className="text-[17px] font-bold text-[#1A221E]">分析対象データの状況</h3>

          {activeRace ? (
            <dl className="divide-y divide-[#ECEFE9] text-[15px]">
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-[#5C6963]">選択レース</dt>
                <dd className="font-bold text-[#1A221E] text-right">{activeRace.title || '無題レース'}</dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-[#5C6963]">コース条件</dt>
                <dd className="font-medium text-[#1A221E] tabular-nums text-right">
                  {activeRace.venue} 芝{activeRace.distance}m（{activeRace.direction}・{activeRace.courseLayout}）
                </dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-[#5C6963]">馬場・天候</dt>
                <dd className="font-medium text-[#1A221E] text-right">
                  {activeRace.condition} · {activeRace.weather}
                </dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-[#5C6963]">出走登録頭数</dt>
                <dd className="font-mono tabular-nums font-bold text-[#1A221E]">
                  {activeRace.entries.length}頭
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-[14px] text-[#5C6963] leading-relaxed">
              レースデータがまだ作成されていません。先にレース条件と出走馬を登録すると、分析対象としてここに表示されます。
            </p>
          )}

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('race')}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#1B5E3C] text-white text-[14px] font-bold hover:bg-[#14482E] cursor-pointer"
            >
              レースデータ入力へ
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('horses')}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl border border-[#CBD2CC] bg-white text-[#1A221E] text-[14px] font-medium hover:bg-[#ECEFE9] cursor-pointer"
            >
              馬プロフィール管理へ
            </button>
          </div>
        </section>

        <section className="bg-white rounded-2xl border border-[#DFE4DF] p-5 space-y-4">
          <div>
            <h3 className="text-[17px] font-bold text-[#1A221E]">脚質データの集計</h3>
            <p className="mt-0.5 text-[13px] text-[#5C6963]">
              対象：{styleBreakdown.scope}（計 {styleBreakdown.total}頭）
            </p>
          </div>

          {styleBreakdown.total === 0 ? (
            <p className="py-6 text-center text-[14px] text-[#5C6963]">
              集計対象の馬データがまだありません。
            </p>
          ) : (
            <ul className="space-y-3">
              {styleBreakdown.rows.map(([label, count]) => {
                const ratio = Math.round((count / styleBreakdown.total) * 100);
                return (
                  <li key={label} className="space-y-1">
                    <div className="flex items-center justify-between text-[14px]">
                      <span className="font-medium text-[#1A221E]">{label}</span>
                      <span className="font-mono tabular-nums text-[#4A5751]">
                        {count}頭（{ratio}%）
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#ECEFE9] overflow-hidden">
                      <div
                        className="h-full bg-[#1B5E3C] rounded-full"
                        style={{ width: `${ratio}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
