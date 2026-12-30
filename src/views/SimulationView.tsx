import { predictDeployment, type DeploymentPrediction } from '../services/deploymentEngine';
import type { RaceData, ScreenId } from '../types/racing';
import { ReplayPanel } from '../components/ReplayPanel';

interface SimulationViewProps {
  activeRace: RaceData | null;
  onNavigate: (screen: ScreenId) => void;
}

export function SimulationView({ activeRace, onNavigate }: SimulationViewProps) {
  const prediction = activeRace && activeRace.entries.length > 0 ? predictDeployment(activeRace) : null;
  const names = (list: DeploymentPrediction['formation']['逃げ候補']) =>
    list.map((a) => `${a.entry.horseNumber} ${a.entry.horseName}`).join('、') || 'なし';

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
          予想のまとめと展開再生です。
        </p>
      </div>

      {prediction && (
        <section className="bg-white rounded-2xl border border-[#DFE4DF] p-4 space-y-2 text-[#1A221E]">
          <p className="text-[13px] font-bold text-[#5C6963]">アプリの予想（{courseLabel}）</p>
          <p className="text-[22px] font-black">ペース {prediction.pace.label}</p>
          <p className="text-[16px] font-bold">逃げ候補：{names(prediction.formation['逃げ候補'])}</p>
          <p className="text-[16px] font-bold">先行集団：{names(prediction.formation['先行集団'])}</p>
          <p className="text-[13px] text-[#5C6963]">理由：{prediction.pace.reasons.join(' / ')}</p>
        </section>
      )}

      {activeRace && <ReplayPanel key={activeRace.id} race={activeRace} />}

      {!activeRace && (
        <button type="button" onClick={() => onNavigate('race')} className="min-h-[46px] w-full rounded-xl bg-[#1B5E3C] text-white text-[14px] font-bold">レースを選ぶ</button>
      )}
    </div>
  );
}
