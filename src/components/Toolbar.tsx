import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  FolderOpen,
  GitBranch,
  GitFork,
  Heart,
  Leaf,
  Loader2,
  Map as MapIcon,
  Moon,
  Palette,
  Plus,
  Search,
  Sun,
  Trees,
  X,
} from 'lucide-react';
import type { BackgroundTemplate, CardShape, Person, Relationship, TreeSettings } from '../types/family';
import { formatLifespan, getInitials } from '../utils/dates';
import { buildBranchOptions } from '../utils/subtreeFilter';
import {
  BACKGROUND_TEMPLATES,
  COLOR_TAGS,
  EDGE_COLOR_PRESETS,
  getBackgroundTemplateMeta,
} from '../utils/styles';

interface ToolbarProps {
  activeTreeName: string;
  savedTreesCount: number;
  people: Person[];
  visiblePeople: Person[];
  relationships: Relationship[];
  subtreeRootIds: string[] | null;
  settings: TreeSettings;
  isExportingPng: boolean;
  onAddPerson: () => void;
  onSelectSearchResult: (personId: string) => void;
  onSelectSubtreeRoot: (rootPersonIds: string[] | null) => void;
  onOpenCalendar: () => void;
  onOpenTreeManager: () => void;
  onAutoLayout: () => void;
  onUpdateSettings: (partial: Partial<TreeSettings>) => void;
}

export function Toolbar({
  activeTreeName,
  savedTreesCount,
  people,
  visiblePeople,
  relationships,
  subtreeRootIds,
  settings,
  isExportingPng,
  onAddPerson,
  onSelectSearchResult,
  onSelectSubtreeRoot,
  onOpenCalendar,
  onOpenTreeManager,
  onAutoLayout,
  onUpdateSettings,
}: ToolbarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isBranchOpen, setIsBranchOpen] = useState(false);
  const [isBgOpen, setIsBgOpen] = useState(false);
  const [isStyleOpen, setIsStyleOpen] = useState(false);

  const searchRef = useRef<HTMLDivElement | null>(null);
  const branchRef = useRef<HTMLDivElement | null>(null);
  const bgRef = useRef<HTMLDivElement | null>(null);
  const styleRef = useRef<HTMLDivElement | null>(null);

  const activeBgMeta = getBackgroundTemplateMeta(settings.backgroundTemplate);
  const branchOptions = useMemo(
    () => buildBranchOptions(people, relationships),
    [people, relationships]
  );

  const activeRootKey = subtreeRootIds ? [...subtreeRootIds].sort().join('::') : null;

  // Close popovers on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) {
        setIsSearchOpen(false);
      }
      if (branchRef.current && !branchRef.current.contains(target)) {
        setIsBranchOpen(false);
      }
      if (bgRef.current && !bgRef.current.contains(target)) {
        setIsBgOpen(false);
      }
      if (styleRef.current && !styleRef.current.contains(target)) {
        setIsStyleOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return visiblePeople.slice(0, 6);
    return visiblePeople.filter((p) => {
      return (
        p.fullName.toLowerCase().includes(q) ||
        (p.maidenName && p.maidenName.toLowerCase().includes(q)) ||
        (p.birthDate && p.birthDate.toLowerCase().includes(q)) ||
        (p.deathDate && p.deathDate.toLowerCase().includes(q)) ||
        (p.bio && p.bio.toLowerCase().includes(q))
      );
    });
  }, [visiblePeople, searchQuery]);

  return (
    <header className="relative z-30 flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/90 bg-white/95 px-3.5 py-2.5 shadow-2xs backdrop-blur-md sm:px-5 dark:border-slate-800 dark:bg-slate-900/95">
      {/* Brand */}
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
          <Trees className="h-5 w-5" />
        </div>
        <div className="leading-tight">
          <h1 className="font-serif text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Drzewo Genealogiczne
          </h1>
          <p className="max-w-[230px] truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-[#1f3a2e] dark:text-emerald-400">
              {activeTreeName}
            </span>{' '}
            • {people.length}{' '}
            {people.length === 1
              ? 'osoba'
              : people.length % 10 >= 2 &&
                  people.length % 10 <= 4 &&
                  (people.length % 100 < 10 || people.length % 100 >= 20)
                ? 'osoby'
                : 'osób'}
          </p>
        </div>
      </div>

      {/* Search Bar */}
      <div ref={searchRef} className="relative order-3 w-full sm:order-2 sm:w-64 md:w-72">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setIsSearchOpen(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setIsSearchOpen(true);
            }}
            placeholder="Szukaj osoby, roku lub notatki..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-2 pr-8 pl-9 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:focus:bg-slate-900"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Wyczyść wyszukiwanie"
              className="absolute right-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {isSearchOpen && people.length > 0 && (
          <div className="absolute top-full left-0 right-0 z-50 mt-1.5 max-h-72 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            {searchResults.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-400">
                Nie znaleziono pasujących osób
              </p>
            ) : (
              searchResults.map((person) => {
                const lifespan = formatLifespan(person.birthDate, person.deathDate);
                const tag = COLOR_TAGS[person.colorTag] ?? COLOR_TAGS.default;
                return (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => {
                      onSelectSearchResult(person.id);
                      setIsSearchOpen(false);
                      setSearchQuery('');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {person.photoDataUrl ? (
                      <img
                        src={person.photoDataUrl}
                        alt={person.fullName}
                        className="h-7 w-7 rounded-full object-cover"
                      />
                    ) : (
                      <span
                        className={[
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold',
                          tag.avatarBg,
                          tag.avatarText,
                        ].join(' ')}
                      >
                        {getInitials(person.fullName)}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {person.fullName}
                      </p>
                      {(lifespan || person.maidenName) && (
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {person.maidenName ? `z d. ${person.maidenName}` : ''}
                          {person.maidenName && lifespan ? ' • ' : ''}
                          {lifespan}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="order-2 flex items-center gap-1.5 sm:order-3">
        {/* Add Person */}
        <button
          type="button"
          onClick={onAddPerson}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          <span className="hidden md:inline">Dodaj osobę</span>
        </button>

        {/* Auto-layout */}
        <button
          type="button"
          onClick={onAutoLayout}
          disabled={people.length === 0}
          title="Automatycznie wyrównaj pokolenia (algorytm Sugiyama)"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <GitFork className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <span className="hidden lg:inline">Auto-układ</span>
        </button>

        {/* Family Calendar Button ("Kalendarz") */}
        <button
          type="button"
          onClick={onOpenCalendar}
          disabled={people.length === 0}
          title="Otwórz całoroczny kalendarz rodzinny"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <Calendar className="h-4 w-4 text-[#6b4f3a] dark:text-amber-300" />
          <span className="hidden md:inline">Kalendarz</span>
        </button>

        {/* Branch View Selector ("Widok gałęzi") */}
        <div ref={branchRef} className="relative">
          <button
            type="button"
            disabled={people.length === 0}
            onClick={() => {
              setIsBranchOpen((v) => !v);
              setIsBgOpen(false);
              setIsStyleOpen(false);
            }}
            title="Filtruj widok od wybranej pary lub osoby"
            aria-label="Widok gałęzi"
            className={[
              'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition disabled:opacity-40',
              isBranchOpen || activeRootKey
                ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700',
            ].join(' ')}
          >
            <GitBranch className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span className="hidden lg:inline">Widok gałęzi</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-60" />
          </button>

          {isBranchOpen && (
            <div className="absolute top-full right-0 z-50 mt-2 max-h-96 w-80 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              <div className="mb-2 px-1.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Widok od wybranej pary
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                  Pokazuje wyłącznie potomków i ich małżonków
                </p>
              </div>

              {/* Full tree option */}
              <button
                type="button"
                onClick={() => {
                  onSelectSubtreeRoot(null);
                  setIsBranchOpen(false);
                }}
                className={[
                  'flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition',
                  !activeRootKey
                    ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800',
                ].join(' ')}
              >
                <span className="flex items-center gap-2">
                  <Trees className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  Całe drzewo (wszystkie gałęzie)
                </span>
                <span className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  {people.length}
                  {!activeRootKey && <Check className="h-3.5 w-3.5 text-emerald-600" />}
                </span>
              </button>

              {branchOptions.pairs.length > 0 && (
                <div className="mt-2.5 border-t border-slate-200/80 pt-2 dark:border-slate-800">
                  <p className="mb-1 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Pary rodziców / Małżeństwa
                  </p>
                  <div className="space-y-1">
                    {branchOptions.pairs.map((option) => {
                      const optKey = [...option.rootPersonIds].sort().join('::');
                      const isActive = activeRootKey === optKey;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => {
                            onSelectSubtreeRoot(option.rootPersonIds);
                            setIsBranchOpen(false);
                          }}
                          className={[
                            'flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition',
                            isActive
                              ? 'bg-emerald-50 font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800',
                          ].join(' ')}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <Heart className="h-3 w-3 shrink-0 text-rose-500" />
                            <span className="truncate">{option.label}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-slate-400">
                            {option.descendantCount} os.
                            {isActive && <Check className="h-3.5 w-3.5 text-emerald-600" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {branchOptions.singles.length > 0 && (
                <div className="mt-2.5 border-t border-slate-200/80 pt-2 dark:border-slate-800">
                  <p className="mb-1 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Pojedyncze osoby
                  </p>
                  <div className="space-y-1">
                    {branchOptions.singles.map((option) => {
                      const optKey = [...option.rootPersonIds].sort().join('::');
                      const isActive = activeRootKey === optKey;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => {
                            onSelectSubtreeRoot(option.rootPersonIds);
                            setIsBranchOpen(false);
                          }}
                          className={[
                            'flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs transition',
                            isActive
                              ? 'bg-emerald-50 font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
                          ].join(' ')}
                        >
                          <span className="truncate">{option.label}</span>
                          <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-slate-400">
                            {option.descendantCount} os.
                            {isActive && <Check className="h-3.5 w-3.5 text-emerald-600" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Background Template Selector ("Szablon tła") */}
        <div ref={bgRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setIsBgOpen((v) => !v);
              setIsBranchOpen(false);
              setIsStyleOpen(false);
            }}
            title={`Szablon tła: ${activeBgMeta.name}`}
            aria-label="Szablon tła"
            className={[
              'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition',
              isBgOpen
                ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700',
            ].join(' ')}
          >
            <Leaf className="h-4 w-4 text-[#1f3a2e] dark:text-emerald-400" />
            <span className="hidden md:inline">Szablon tła</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-60" />
          </button>

          {isBgOpen && (
            <div className="absolute top-full right-0 z-50 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              <div className="mb-2.5 flex items-center justify-between px-1">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Szablon tła
                </h3>
                <div className="flex items-center gap-1" title="Paleta: ciemna zieleń i brąz">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#1f3a2e]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#2d4c3b]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#4a3728]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#6b4f3a]" />
                </div>
              </div>

              <div className="space-y-1.5">
                {BACKGROUND_TEMPLATES.map((tpl) => {
                  const isActive = settings.backgroundTemplate === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ backgroundTemplate: tpl.id as BackgroundTemplate });
                        setIsBgOpen(false);
                      }}
                      className={[
                        'flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition',
                        isActive
                          ? 'border-[#1f3a2e] bg-[#1f3a2e]/5 dark:border-emerald-500 dark:bg-emerald-950/40'
                          : 'border-slate-200/80 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/80',
                      ].join(' ')}
                    >
                      {/* Mini SVG thumbnail preview */}
                      <div
                        className="relative flex h-10 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200/80 dark:border-slate-700"
                        style={{ backgroundColor: tpl.lightBg }}
                      >
                        <TemplateMiniPreview template={tpl.id} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                            {tpl.name}
                          </span>
                          {isActive && (
                            <Check className="h-3.5 w-3.5 shrink-0 text-[#1f3a2e] dark:text-emerald-400" />
                          )}
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {tpl.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Template Customization Popover */}
        <div ref={styleRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setIsStyleOpen((v) => !v);
              setIsBranchOpen(false);
              setIsBgOpen(false);
            }}
            title="Styl kart i linii"
            className={[
              'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition',
              isStyleOpen
                ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700',
            ].join(' ')}
          >
            <Palette className="h-4 w-4" />
            <span className="hidden xl:inline">Styl</span>
          </button>

          {isStyleOpen && (
            <div className="absolute top-full right-0 z-50 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Personalizacja szablonu
              </h3>

              {/* Card shape */}
              <div className="mt-3">
                <span className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Kształt kart
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'rounded', label: 'Zaokrąglone' },
                      { id: 'classic', label: 'Klasyczne' },
                    ] as { id: CardShape; label: string }[]
                  ).map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => onUpdateSettings({ cardShape: option.id })}
                      className={[
                        'rounded-xl border px-3 py-2 text-xs font-medium transition',
                        settings.cardShape === option.id
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
                      ].join(' ')}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Edge line color */}
              <div className="mt-4">
                <span className="mb-2 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Kolor linii łączących
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {EDGE_COLOR_PRESETS.map((preset) => {
                    const active = settings.edgeColor.toLowerCase() === preset.value.toLowerCase();
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        title={preset.label}
                        onClick={() => onUpdateSettings({ edgeColor: preset.value })}
                        className={[
                          'flex h-7 w-7 items-center justify-center rounded-full transition',
                          active
                            ? 'scale-110 ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-900'
                            : 'hover:scale-105',
                        ].join(' ')}
                        style={{ backgroundColor: preset.value }}
                      >
                        {active && <Check className="h-3.5 w-3.5 text-white" />}
                      </button>
                    );
                  })}
                  <label
                    title="Własny kolor linii"
                    className="relative flex h-7 w-7 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-slate-300 text-[10px] font-bold text-slate-500 hover:border-slate-500 dark:border-slate-600"
                  >
                    +
                    <input
                      type="color"
                      value={settings.edgeColor}
                      onChange={(e) => onUpdateSettings({ edgeColor: e.target.value })}
                      className="absolute inset-0 cursor-pointer opacity-0"
                    />
                  </label>
                </div>
              </div>

              {/* Group by color row toggle */}
              <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-200/80 pt-3 dark:border-slate-800">
                <div className="min-w-0">
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Ten sam kolor = ta sama linia
                  </span>
                  <span className="block text-[10px] text-slate-400 dark:text-slate-500">
                    Auto-układ wyrównuje karty wg koloru
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.groupByColor}
                  onClick={() => onUpdateSettings({ groupByColor: !settings.groupByColor })}
                  className={[
                    'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors',
                    settings.groupByColor ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform',
                      settings.groupByColor ? 'translate-x-4.5' : 'translate-x-1',
                    ].join(' ')}
                  />
                </button>
              </div>

              {/* Minimap toggle */}
              <div className="mt-4 flex items-center justify-between border-t border-slate-200/80 pt-3 dark:border-slate-800">
                <span className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <MapIcon className="h-3.5 w-3.5 text-slate-400" />
                  Pokaż minimapę
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.showMinimap}
                  onClick={() => onUpdateSettings({ showMinimap: !settings.showMinimap })}
                  className={[
                    'relative inline-flex h-5 w-9 items-center rounded-full transition-colors',
                    settings.showMinimap ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform',
                      settings.showMinimap ? 'translate-x-4.5' : 'translate-x-1',
                    ].join(' ')}
                  />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Theme Switcher */}
        <button
          type="button"
          onClick={() =>
            onUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
          }
          title={settings.theme === 'dark' ? 'Przełącz na motyw jasny' : 'Przełącz na motyw ciemny'}
          className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          {settings.theme === 'dark' ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4 text-slate-600" />
          )}
        </button>

        {/* File & Multi-Tree Manager Button ("Plik") */}
        <button
          type="button"
          onClick={() => {
            setIsBranchOpen(false);
            setIsBgOpen(false);
            setIsStyleOpen(false);
            onOpenTreeManager();
          }}
          title="Plik: zapisane drzewa, import/eksport JSON i PNG"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          {isExportingPng ? (
            <Loader2 className="h-4 w-4 animate-spin text-emerald-500" />
          ) : (
            <FolderOpen className="h-4 w-4 text-[#1f3a2e] dark:text-emerald-400" />
          )}
          <span className="hidden sm:inline">Plik</span>
          {savedTreesCount > 1 && (
            <span className="rounded-full bg-[#1f3a2e]/10 px-1.5 py-0.2 text-[10px] font-bold text-[#1f3a2e] dark:bg-emerald-950 dark:text-emerald-300">
              {savedTreesCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}

function TemplateMiniPreview({ template }: { template: BackgroundTemplate }) {
  if (template === 'minimal') {
    return (
      <svg viewBox="0 0 48 40" className="h-full w-full">
        <circle cx="12" cy="12" r="1" fill="#b8b0a2" />
        <circle cx="24" cy="12" r="1" fill="#b8b0a2" />
        <circle cx="36" cy="12" r="1" fill="#b8b0a2" />
        <circle cx="12" cy="24" r="1" fill="#b8b0a2" />
        <circle cx="24" cy="24" r="1" fill="#b8b0a2" />
        <circle cx="36" cy="24" r="1" fill="#b8b0a2" />
      </svg>
    );
  }
  if (template === 'botanical') {
    return (
      <svg viewBox="0 0 48 40" className="h-full w-full">
        <path d="M 3 3 C 10 5, 14 9, 18 16" fill="none" stroke="#4a3728" strokeWidth="1.2" opacity="0.65" />
        <ellipse cx="11" cy="7" rx="3.5" ry="1.8" transform="rotate(-20 11 7)" fill="#1f3a2e" opacity="0.55" />
        <ellipse cx="7" cy="13" rx="3.2" ry="1.6" transform="rotate(60 7 13)" fill="#2d4c3b" opacity="0.55" />
        <path d="M 45 37 C 38 35, 34 31, 30 24" fill="none" stroke="#4a3728" strokeWidth="1.2" opacity="0.65" />
        <ellipse cx="37" cy="33" rx="3.5" ry="1.8" transform="rotate(-20 37 33)" fill="#1f3a2e" opacity="0.55" />
      </svg>
    );
  }
  if (template === 'forest') {
    return (
      <svg viewBox="0 0 48 40" className="h-full w-full">
        <ellipse cx="24" cy="15" rx="15" ry="10" fill="#1f3a2e" opacity="0.22" />
        <ellipse cx="17" cy="18" rx="9" ry="7" fill="#2d4c3b" opacity="0.2" />
        <ellipse cx="31" cy="18" rx="9" ry="7" fill="#2d4c3b" opacity="0.2" />
        <path d="M 21 37 C 22 30, 23 24, 24 18 C 25 24, 26 30, 27 37 Z" fill="#4a3728" opacity="0.55" />
        <path d="M 24 23 L 15 15 M 24 23 L 33 15" stroke="#4a3728" strokeWidth="1.2" opacity="0.55" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 40" className="h-full w-full">
      <rect x="4" y="4" width="40" height="32" rx="1.5" fill="none" stroke="#4a3728" strokeWidth="1" opacity="0.55" />
      <rect x="7" y="7" width="34" height="26" rx="1" fill="none" stroke="#6b4f3a" strokeWidth="0.7" opacity="0.4" />
      <circle cx="7" cy="7" r="1.6" fill="#1f3a2e" opacity="0.6" />
      <circle cx="41" cy="7" r="1.6" fill="#1f3a2e" opacity="0.6" />
      <circle cx="7" cy="33" r="1.6" fill="#1f3a2e" opacity="0.6" />
      <circle cx="41" cy="33" r="1.6" fill="#1f3a2e" opacity="0.6" />
    </svg>
  );
}
