import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  Download,
  FolderOpen,
  GitBranch,
  GitFork,
  Heart,
  Loader2,
  Map as MapIcon,
  Moon,
  Palette,
  Plus,
  Search,
  Sparkles,
  Sun,
  Trees,
  X,
} from 'lucide-react';
import type {
  BackgroundTemplate,
  CardShape,
  Person,
  Relationship,
  TreeSettings,
} from '../types/family';
import { formatLifespan, getInitials } from '../utils/dates';
import { buildBranchOptions } from '../utils/subtreeFilter';
import {
  BACKGROUND_TEMPLATES,
  COLOR_TAGS,
  EDGE_COLOR_PRESETS,
  getBackgroundTemplateMeta,
  isPosterTemplate,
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
  onOpenPrintModal: () => void;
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
  onOpenPrintModal,
  onOpenTreeManager,
  onAutoLayout,
  onUpdateSettings,
}: ToolbarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isLayoutOpen, setIsLayoutOpen] = useState(false);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isAppearanceOpen, setIsAppearanceOpen] = useState(false);

  const searchRef = useRef<HTMLDivElement | null>(null);
  const layoutRef = useRef<HTMLDivElement | null>(null);
  const filterRef = useRef<HTMLDivElement | null>(null);
  const appearanceRef = useRef<HTMLDivElement | null>(null);

  const activeThemeMeta = getBackgroundTemplateMeta(settings.backgroundTemplate);
  const branchOptions = useMemo(
    () => buildBranchOptions(people, relationships),
    [people, relationships]
  );

  const activeRootKey = subtreeRootIds ? [...subtreeRootIds].sort().join('::') : null;

  const closeAllPopovers = () => {
    setIsLayoutOpen(false);
    setIsFilterOpen(false);
    setIsAppearanceOpen(false);
  };

  // Close popovers on outside click or Escape
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) {
        setIsSearchOpen(false);
      }
      if (layoutRef.current && !layoutRef.current.contains(target)) {
        setIsLayoutOpen(false);
      }
      if (filterRef.current && !filterRef.current.contains(target)) {
        setIsFilterOpen(false);
      }
      if (appearanceRef.current && !appearanceRef.current.contains(target)) {
        setIsAppearanceOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSearchOpen(false);
        setIsLayoutOpen(false);
        setIsFilterOpen(false);
        setIsAppearanceOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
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
      <div ref={searchRef} className="relative order-3 w-full sm:order-2 sm:w-56 md:w-64 xl:w-72">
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

      {/* Action Buttons (exact order: + Dodaj osobę -> Układ -> Filtr widoku -> Kalendarz -> Wygląd -> Eksport -> Projekty) */}
      <div className="order-2 flex items-center gap-1.5 sm:order-3">
        {/* 1. + Dodaj osobę */}
        <button
          type="button"
          onClick={() => {
            closeAllPopovers();
            onAddPerson();
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          <span className="hidden md:inline">Dodaj osobę</span>
        </button>

        {/* 2. Układ (dropdown: Wyrównaj automatycznie + Ten sam kolor = ta sama linia) */}
        <div ref={layoutRef} className="relative">
          <button
            type="button"
            disabled={people.length === 0}
            onClick={() => {
              setIsLayoutOpen((v) => !v);
              setIsFilterOpen(false);
              setIsAppearanceOpen(false);
            }}
            title="Układ drzewa i reguły automatycznego rozmieszczania"
            aria-label="Układ"
            aria-expanded={isLayoutOpen}
            className={[
              'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition disabled:opacity-40',
              isLayoutOpen
                ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700',
            ].join(' ')}
          >
            <GitFork className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span className="hidden lg:inline">Układ</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-60" />
          </button>

          {isLayoutOpen && (
            <div className="absolute top-full left-0 z-50 mt-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              <div className="mb-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Układ drzewa
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                  Automatyczne rozmieszczanie pokoleń od najstarszych na dole
                </p>
              </div>

              <button
                type="button"
                disabled={people.length === 0}
                onClick={() => {
                  onAutoLayout();
                  setIsLayoutOpen(false);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1f3a2e] px-3.5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#2d4c3b] disabled:opacity-40 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Wyrównaj automatycznie
              </button>

              <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-slate-200/80 pt-3 dark:border-slate-800">
                <div className="min-w-0">
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                    Ten sam kolor = ta sama linia
                  </span>
                  <span className="block text-[11px] text-slate-400 dark:text-slate-500">
                    Auto-układ wyrównuje karty wg koloru
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Ten sam kolor = ta sama linia"
                  aria-checked={settings.groupByColor}
                  onClick={() => onUpdateSettings({ groupByColor: !settings.groupByColor })}
                  className={[
                    'relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors',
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
            </div>
          )}
        </div>

        {/* 3. Filtr widoku (previously Widok gałęzi) */}
        <div ref={filterRef} className="relative">
          <button
            type="button"
            disabled={people.length === 0}
            onClick={() => {
              setIsFilterOpen((v) => !v);
              setIsLayoutOpen(false);
              setIsAppearanceOpen(false);
            }}
            title="Filtruj widok: całe drzewo lub wybrana gałąź potomków"
            aria-label="Filtr widoku"
            aria-expanded={isFilterOpen}
            className={[
              'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition disabled:opacity-40',
              isFilterOpen || activeRootKey
                ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700',
            ].join(' ')}
          >
            <GitBranch className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span className="hidden lg:inline">Filtr widoku</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-60" />
          </button>

          {isFilterOpen && (
            <div className="absolute top-full left-0 z-50 mt-2 max-h-[min(24rem,calc(100vh-5.5rem))] w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              <div className="mb-2 px-1.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Filtr widoku
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                  Całe drzewo lub wybrana gałąź potomków
                </p>
              </div>

              {/* Full tree option */}
              <button
                type="button"
                onClick={() => {
                  onSelectSubtreeRoot(null);
                  setIsFilterOpen(false);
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
                            setIsFilterOpen(false);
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
                            setIsFilterOpen(false);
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

        {/* 4. Kalendarz */}
        <button
          type="button"
          onClick={() => {
            closeAllPopovers();
            onOpenCalendar();
          }}
          disabled={people.length === 0}
          title="Otwórz całoroczny kalendarz rodzinny"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <Calendar className="h-4 w-4 text-[#6b4f3a] dark:text-amber-300" />
          <span className="hidden lg:inline">Kalendarz</span>
        </button>

        {/* 5. Wygląd (unified panel: Motyw + Personalizacja + Interfejs) */}
        <div ref={appearanceRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setIsAppearanceOpen((v) => !v);
              setIsLayoutOpen(false);
              setIsFilterOpen(false);
            }}
            title={`Wygląd — aktywny motyw: ${activeThemeMeta.name}`}
            aria-label="Wygląd"
            aria-expanded={isAppearanceOpen}
            className={[
              'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition',
              isAppearanceOpen
                ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700',
            ].join(' ')}
          >
            <Palette className="h-4 w-4 text-[#1f3a2e] dark:text-emerald-400" />
            <span className="hidden md:inline">Wygląd</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-60" />
          </button>

          {isAppearanceOpen && (
            <div className="absolute top-full right-0 z-50 mt-2 max-h-[calc(100vh-5.5rem)] w-[352px] max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              {/* Section 1: Motyw */}
              <div>
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Motyw
                  </h3>
                  <span className="text-[10px] font-medium text-slate-400">
                    1 roboczy • 3 prezentowe
                  </span>
                </div>

                <div className="space-y-1.5">
                  {BACKGROUND_TEMPLATES.map((tpl) => {
                    const isActive = settings.backgroundTemplate === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ backgroundTemplate: tpl.id as BackgroundTemplate })
                        }
                        className={[
                          'flex w-full items-center gap-3 rounded-xl border p-2 text-left transition',
                          isActive
                            ? 'border-[#1f3a2e] bg-[#1f3a2e]/5 dark:border-emerald-500 dark:bg-emerald-950/40'
                            : 'border-slate-200/80 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/80',
                        ].join(' ')}
                      >
                        <div
                          className="relative flex h-10 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200/80 dark:border-slate-700"
                          style={{ backgroundColor: tpl.lightBg }}
                        >
                          <ThemeMiniPreview template={tpl.id} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                              {tpl.name}
                            </span>
                            <div className="flex shrink-0 items-center gap-1">
                              <span
                                className={[
                                  'rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide',
                                  tpl.isPoster
                                    ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200'
                                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
                                ].join(' ')}
                              >
                                {tpl.badge}
                              </span>
                              {isActive && (
                                <Check className="h-3.5 w-3.5 shrink-0 text-[#1f3a2e] dark:text-emerald-400" />
                              )}
                            </div>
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

              {/* Section 2: Personalizacja */}
              <div className="mt-4 border-t border-slate-200/80 pt-3.5 dark:border-slate-800">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Personalizacja
                </h3>

                {isPosterTemplate(settings.backgroundTemplate) && (
                  <p className="mt-2 rounded-xl bg-amber-50/90 px-2.5 py-2 text-[11px] leading-snug text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                    Aktywny jest motyw prezentowy (<strong>{activeThemeMeta.name}</strong>) z własną
                    typografią i kolorami linii. Kształt kart i kolor linii dotyczą motywu{' '}
                    <em>Technicznego</em>.
                  </p>
                )}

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
                <div className="mt-3.5">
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
              </div>

              {/* Section 3: Interfejs */}
              <div className="mt-4 space-y-3 border-t border-slate-200/80 pt-3.5 dark:border-slate-800">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Interfejs
                </h3>

                {/* Light / Dark mode toggle */}
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                    {settings.theme === 'dark' ? (
                      <Moon className="h-3.5 w-3.5 text-amber-400" />
                    ) : (
                      <Sun className="h-3.5 w-3.5 text-amber-500" />
                    )}
                    Tryb ciemny
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Tryb ciemny"
                    aria-checked={settings.theme === 'dark'}
                    onClick={() =>
                      onUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
                    }
                    className={[
                      'relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors',
                      settings.theme === 'dark'
                        ? 'bg-emerald-600'
                        : 'bg-slate-300 dark:bg-slate-700',
                    ].join(' ')}
                  >
                    <span
                      className={[
                        'inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform',
                        settings.theme === 'dark' ? 'translate-x-4.5' : 'translate-x-1',
                      ].join(' ')}
                    />
                  </button>
                </div>

                {/* Minimap toggle */}
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <MapIcon className="h-3.5 w-3.5 text-slate-400" />
                    Pokaż minimapę
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Pokaż minimapę"
                    aria-checked={settings.showMinimap}
                    onClick={() => onUpdateSettings({ showMinimap: !settings.showMinimap })}
                    className={[
                      'relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors',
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
            </div>
          )}
        </div>

        {/* 6. Eksport (previously Drukuj) */}
        <button
          type="button"
          disabled={people.length === 0}
          onClick={() => {
            closeAllPopovers();
            onOpenPrintModal();
          }}
          title="Eksportuj plakat do druku (PDF / PNG)"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#1f3a2e]/25 bg-[#1f3a2e]/5 px-2.5 py-2 text-xs font-semibold text-[#1f3a2e] transition hover:bg-[#1f3a2e]/10 disabled:opacity-40 dark:border-emerald-700/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70"
        >
          {isExportingPng ? (
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          <span className="hidden lg:inline">Eksport</span>
        </button>

        {/* 7. Projekty + saved trees counter (previously Plik) */}
        <button
          type="button"
          onClick={() => {
            closeAllPopovers();
            onOpenTreeManager();
          }}
          title="Projekty i zapisane drzewa (JSON)"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <FolderOpen className="h-4 w-4 text-[#1f3a2e] dark:text-emerald-400" />
          <span className="hidden sm:inline">Projekty</span>
          {savedTreesCount > 0 && (
            <span className="rounded-full bg-[#1f3a2e]/10 px-1.5 py-0.2 text-[10px] font-bold text-[#1f3a2e] dark:bg-emerald-950 dark:text-emerald-300">
              {savedTreesCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}

function ThemeMiniPreview({ template }: { template: BackgroundTemplate }) {
  if (template === 'technical') {
    return (
      <svg viewBox="0 0 52 44" className="h-full w-full">
        <circle cx="10" cy="10" r="0.9" fill="#c7c0b3" />
        <circle cx="26" cy="10" r="0.9" fill="#c7c0b3" />
        <circle cx="42" cy="10" r="0.9" fill="#c7c0b3" />
        <circle cx="10" cy="34" r="0.9" fill="#c7c0b3" />
        <circle cx="42" cy="34" r="0.9" fill="#c7c0b3" />
        <rect x="8" y="13" width="14" height="17" rx="2.5" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
        <rect x="8" y="13" width="14" height="2.8" rx="1" fill="#10b981" />
        <rect x="30" y="13" width="14" height="17" rx="2.5" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
        <rect x="30" y="13" width="14" height="2.8" rx="1" fill="#0ea5e9" />
        <line x1="22" y1="21.5" x2="30" y2="21.5" stroke="#4a3728" strokeWidth="1.2" />
      </svg>
    );
  }
  if (template === 'vintage') {
    return (
      <svg viewBox="0 0 52 44" className="h-full w-full">
        <rect x="4" y="4" width="44" height="36" rx="1" fill="none" stroke="#6B543A" strokeWidth="1.1" />
        <rect x="7" y="7" width="38" height="30" rx="0.5" fill="none" stroke="#8C6D46" strokeWidth="0.65" opacity="0.7" />
        <line x1="17" y1="12" x2="35" y2="12" stroke="#2E2218" strokeWidth="1.2" opacity="0.75" />
        <circle cx="18" cy="25" r="4.5" fill="#EAE1D2" stroke="#8C6D46" strokeWidth="1" />
        <circle cx="34" cy="25" r="4.5" fill="#EAE1D2" stroke="#8C6D46" strokeWidth="1" />
        <line x1="22.5" y1="25" x2="29.5" y2="25" stroke="#5C4A32" strokeWidth="0.9" />
      </svg>
    );
  }
  if (template === 'botanical') {
    return (
      <svg viewBox="0 0 52 44" className="h-full w-full">
        <rect x="4" y="4" width="44" height="36" rx="1.5" fill="none" stroke="#4A6B53" strokeWidth="0.8" opacity="0.45" />
        <path d="M 4 5 C 10 6, 14 10, 17 15" fill="none" stroke="#2D4C3B" strokeWidth="1" opacity="0.65" />
        <ellipse cx="11" cy="8" rx="3.4" ry="1.6" transform="rotate(-18 11 8)" fill="#5F7A61" opacity="0.45" />
        <path d="M 48 39 C 42 38, 38 34, 35 29" fill="none" stroke="#2D4C3B" strokeWidth="1" opacity="0.65" />
        <ellipse cx="41" cy="36" rx="3.4" ry="1.6" transform="rotate(-18 41 36)" fill="#5F7A61" opacity="0.45" />
        <path d="M 14 31 L 14 23 A 4.5 4.5 0 0 1 23 23 L 23 31 Z" fill="#EEF2EC" stroke="#2D4C3B" strokeWidth="1" />
        <path d="M 29 31 L 29 23 A 4.5 4.5 0 0 1 38 23 L 38 31 Z" fill="#EEF2EC" stroke="#2D4C3B" strokeWidth="1" />
        <line x1="23" y1="26" x2="29" y2="26" stroke="#4A6B53" strokeWidth="0.9" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 52 44" className="h-full w-full">
      <rect x="4" y="4" width="44" height="36" fill="none" stroke="#D4AF37" strokeWidth="1.1" opacity="0.88" />
      <rect x="7" y="7" width="38" height="30" fill="none" stroke="#D4AF37" strokeWidth="0.6" opacity="0.5" />
      <line x1="16" y1="12" x2="36" y2="12" stroke="#F3EFE6" strokeWidth="1.2" opacity="0.85" />
      <circle cx="18" cy="25" r="4.5" fill="#18302A" stroke="#D4AF37" strokeWidth="1" />
      <circle cx="34" cy="25" r="4.5" fill="#18302A" stroke="#D4AF37" strokeWidth="1" />
      <line x1="22.5" y1="25" x2="29.5" y2="25" stroke="#D4AF37" strokeWidth="0.9" opacity="0.8" />
    </svg>
  );
}
