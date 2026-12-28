import { useMemo, useState } from 'react';
import { Copy, FileSpreadsheet, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { DEFAULT_RUNNING_STYLES, type HorseProfile } from '../types/racing';
import { formatDateTimeJa } from '../utils/id';

type SortKey = 'updatedDesc' | 'nameAsc' | 'styleAsc';

interface HorsesViewProps {
  horses: HorseProfile[];
  onAddHorse: () => void;
  onEditHorse: (horse: HorseProfile) => void;
  onDuplicateHorse: (horse: HorseProfile) => void;
  onRequestDelete: (horse: HorseProfile) => void;
  onOpenCsv: () => void;
}

export function HorsesView({
  horses,
  onAddHorse,
  onEditHorse,
  onDuplicateHorse,
  onRequestDelete,
  onOpenCsv,
}: HorsesViewProps) {
  const [query, setQuery] = useState('');
  const [styleFilter, setStyleFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('updatedDesc');

  const availableStyles = useMemo(() => {
    const seen = new Set<string>(DEFAULT_RUNNING_STYLES);
    const extras: string[] = [];
    for (const h of horses) {
      const s = h.runningStyle.trim();
      if (s && !seen.has(s)) {
        seen.add(s);
        extras.push(s);
      }
    }
    return [...DEFAULT_RUNNING_STYLES, ...extras];
  }, [horses]);

  const filteredHorses = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const matched = horses.filter((horse) => {
      if (styleFilter === 'UNSET') {
        if (horse.runningStyle.trim() !== '') return false;
      } else if (styleFilter !== 'ALL') {
        if (horse.runningStyle.trim() !== styleFilter) return false;
      }
      if (!normalizedQuery) return true;
      return horse.name.toLowerCase().includes(normalizedQuery);
    });

    const sorted = [...matched];
    if (sortBy === 'nameAsc') {
      sorted.sort((a, b) => a.name.localeCompare(b.name, 'ja'));
    } else if (sortBy === 'styleAsc') {
      sorted.sort((a, b) => {
        const styleCmp = (a.runningStyle || 'んん').localeCompare(b.runningStyle || 'んん', 'ja');
        if (styleCmp !== 0) return styleCmp;
        return a.name.localeCompare(b.name, 'ja');
      });
    } else {
      sorted.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    }
    return sorted;
  }, [horses, query, styleFilter, sortBy]);

  const hasFilters = query.trim().length > 0 || styleFilter !== 'ALL';

  return (
    <div className="space-y-5 md:space-y-6">
      {/* Page Header (Desktop) + Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h2 className="hidden md:block text-[26px] font-bold tracking-tight text-[#1A221E]">
            馬プロフィール管理
          </h2>
          <p className="text-[14px] md:text-[15px] text-[#4A5751] mt-0 md:mt-1 tabular-nums">
            登録済み {horses.length}頭
            {hasFilters && ` · 表示中 ${filteredHorses.length}頭`}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenCsv}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 min-h-[46px] px-4 rounded-xl border border-[#CBD2CC] bg-white text-[14px] font-medium text-[#1A221E] hover:bg-[#ECEFE9] transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#1B5E3C] shrink-0" />
            CSV保存・復元
          </button>
          <button
            type="button"
            onClick={onAddHorse}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-[#1B5E3C] text-white text-[14px] font-bold hover:bg-[#14482E] active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            馬を登録
          </button>
        </div>
      </div>

      {/* Search & Filter Panel */}
      <section className="bg-white rounded-2xl border border-[#DFE4DF] p-4 md:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-[#68756F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="馬名で検索"
              aria-label="馬名で検索"
              className="w-full min-h-[48px] pl-11 pr-11 rounded-xl border border-[#CBD2CC] bg-[#F9FAF9] text-[#1A221E] placeholder:text-[#7E8C85] focus:outline-none focus:bg-white focus:border-[#1B5E3C] focus:ring-2 focus:ring-[#1B5E3C]/25"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="検索文字を消去"
                className="min-w-[40px] min-h-[40px] absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center rounded-lg text-[#5C6963] hover:bg-[#ECEFE9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="sm:w-44 shrink-0">
            <label htmlFor="horse-sort-select" className="sr-only">
              並び順
            </label>
            <select
              id="horse-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#CBD2CC] bg-[#F9FAF9] text-[#1A221E] text-[15px] focus:outline-none focus:bg-white focus:border-[#1B5E3C] focus:ring-2 focus:ring-[#1B5E3C]/25 cursor-pointer"
            >
              <option value="updatedDesc">更新が新しい順</option>
              <option value="nameAsc">馬名（五十音順）</option>
              <option value="styleAsc">脚質順</option>
            </select>
          </div>
        </div>

        {/* Interactive Filter Controls */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
          role="group"
          aria-label="脚質で絞り込み"
        >
          <button
            type="button"
            onClick={() => setStyleFilter('ALL')}
            className={`min-h-[40px] px-3.5 rounded-lg text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              styleFilter === 'ALL'
                ? 'bg-[#1B5E3C] text-white'
                : 'bg-[#F5F6F4] text-[#4A5751] hover:bg-[#ECEFE9] hover:text-[#1A221E]'
            }`}
          >
            すべて
          </button>
          {availableStyles.map((style) => (
            <button
              key={style}
              type="button"
              onClick={() => setStyleFilter(style)}
              className={`min-h-[40px] px-3.5 rounded-lg text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                styleFilter === style
                  ? 'bg-[#1B5E3C] text-white'
                  : 'bg-[#F5F6F4] text-[#4A5751] hover:bg-[#ECEFE9] hover:text-[#1A221E]'
              }`}
            >
              {style}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setStyleFilter('UNSET')}
            className={`min-h-[40px] px-3.5 rounded-lg text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              styleFilter === 'UNSET'
                ? 'bg-[#1B5E3C] text-white'
                : 'bg-[#F5F6F4] text-[#4A5751] hover:bg-[#ECEFE9] hover:text-[#1A221E]'
            }`}
          >
            未設定
          </button>
        </div>
      </section>

      {/* Horse Profile List */}
      {horses.length === 0 ? (
        <section className="bg-white rounded-2xl border border-[#DFE4DF] p-8 md:p-12 text-center">
          <h3 className="text-[19px] font-bold text-[#1A221E]">
            馬プロフィールがまだありません
          </h3>
          <p className="mt-2.5 text-[15px] text-[#4A5751] max-w-md mx-auto leading-relaxed">
            まずは1頭ずつ登録するか、お手元のCSVファイルからまとめて読み込んでください。データはすべてこのブラウザに保存されます。
          </p>
          <div className="mt-6 flex flex-col sm:flex-row justify-center gap-3">
            <button
              type="button"
              onClick={onAddHorse}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-xl bg-[#1B5E3C] text-white text-[15px] font-bold hover:bg-[#14482E] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              馬を登録する
            </button>
            <button
              type="button"
              onClick={onOpenCsv}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-xl border border-[#CBD2CC] bg-white text-[#1A221E] text-[15px] font-medium hover:bg-[#ECEFE9] transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#1B5E3C]" />
              CSVを読み込む
            </button>
          </div>
        </section>
      ) : filteredHorses.length === 0 ? (
        <section className="bg-white rounded-2xl border border-[#DFE4DF] p-8 text-center">
          <h3 className="text-[17px] font-bold text-[#1A221E]">
            条件に一致する馬が見つかりません
          </h3>
          <p className="mt-2 text-[14px] text-[#5C6963]">
            検索文字または脚質の絞り込みを変更してください。
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setStyleFilter('ALL');
            }}
            className="mt-5 min-h-[46px] px-5 rounded-xl border border-[#CBD2CC] bg-white text-[14px] font-medium text-[#1A221E] hover:bg-[#ECEFE9] cursor-pointer"
          >
            条件をリセット
          </button>
        </section>
      ) : (
        <ul className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 md:gap-4">
          {filteredHorses.map((horse) => {
            const metaLine = [
              horse.runningStyle || '脚質未設定',
              horse.moveType,
              horse.startDash || 'スタート未設定',
              horse.horseType || 'タイプ未設定',
            ].filter(Boolean).join(' · ');

            return (
              <li
                key={horse.id}
                className="bg-white rounded-2xl border border-[#DFE4DF] p-5 flex flex-col justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-[18px] font-bold text-[#1A221E] leading-snug break-words">
                      {horse.name}
                    </h3>
                    <span className="text-[12px] font-mono tabular-nums text-[#68756F] whitespace-nowrap shrink-0 mt-1">
                      {formatDateTimeJa(horse.updatedAt).slice(5, 10)}
                    </span>
                  </div>

                  {/* Unboxed clean metadata line (zero pill clutter) */}
                  <p className="mt-1.5 text-[14px] font-medium text-[#1B5E3C] leading-relaxed">
                    {metaLine}
                  </p>

                  {horse.memo ? (
                    <p className="mt-2.5 text-[14px] text-[#4A5751] leading-relaxed whitespace-pre-wrap line-clamp-3">
                      {horse.memo}
                    </p>
                  ) : (
                    <p className="mt-2.5 text-[13px] text-[#809089]">メモ未入力</p>
                  )}
                </div>

                {/* Spacious mobile-friendly action buttons */}
                <div className="pt-3 border-t border-[#ECEFE9] grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => onEditHorse(horse)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-[#F5F6F4] text-[#1A221E] text-[14px] font-medium hover:bg-[#EAF2ED] hover:text-[#14482E] transition-colors cursor-pointer"
                  >
                    <Pencil className="w-4 h-4 shrink-0" />
                    編集
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateHorse(horse)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-[#F5F6F4] text-[#1A221E] text-[14px] font-medium hover:bg-[#ECEFE9] transition-colors cursor-pointer"
                  >
                    <Copy className="w-4 h-4 shrink-0" />
                    複製
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestDelete(horse)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-[#F5F6F4] text-[#B42318] text-[14px] font-medium hover:bg-[#FEF3F2] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" />
                    削除
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
