import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, Check, ChevronDown, Search, X } from 'lucide-react';
import { ColumnSummary, UniqueValueEntry } from '../utils/csvParser';

interface ColumnValueDropdownProps {
  column: ColumnSummary;
  selectedValue: string | null;
  hasOtherActiveFilter?: boolean;
  onSelectValue: (value: string | null) => void;
}

type SortMode = 'count' | 'alpha';

const INITIAL_RENDER_LIMIT = 250;

export const ColumnValueDropdown: React.FC<ColumnValueDropdownProps> = ({
  column,
  selectedValue,
  hasOtherActiveFilter = false,
  onSelectValue,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('count');
  const [renderLimit, setRenderLimit] = useState(INITIAL_RENDER_LIMIT);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedEntry = useMemo(() => {
    if (selectedValue === null) return null;
    return column.uniqueValues.find((u) => u.value === selectedValue) ?? null;
  }, [column.uniqueValues, selectedValue]);

  const sortedAndFiltered = useMemo(() => {
    let list = column.uniqueValues;

    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      list = list.filter((entry) => {
        if (entry.isEmpty) {
          return '(vide)'.includes(q) || 'rien'.includes(q) || 'vide'.includes(q);
        }
        return entry.value.toLowerCase().includes(q);
      });
    }

    if (sortMode === 'alpha') {
      list = [...list].sort((a, b) => {
        if (a.isEmpty !== b.isEmpty) return a.isEmpty ? 1 : -1;
        return a.value.localeCompare(b.value, 'fr', { sensitivity: 'base', numeric: true });
      });
    }

    return list;
  }, [column.uniqueValues, searchQuery, sortMode]);

  const visibleEntries = useMemo(
    () => sortedAndFiltered.slice(0, renderLimit),
    [sortedAndFiltered, renderLimit]
  );

  const hasMore = sortedAndFiltered.length > visibleEntries.length;

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setRenderLimit(INITIAL_RENDER_LIMIT);
      if (column.uniqueValues.length > 6) {
        requestAnimationFrame(() => {
          searchInputRef.current?.focus();
        });
      }
    } else {
      setSearchQuery('');
    }
  }, [isOpen, column.uniqueValues.length]);

  const toggleOpen = () => {
    if (!isOpen && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setOpenUpward(spaceBelow < 320 && rect.top > 320);
    }
    setIsOpen((prev) => !prev);
  };

  const formatEntryLabel = (entry: UniqueValueEntry) => {
    if (entry.isEmpty) return '(Vide — aucune valeur)';
    if (entry.isWhitespaceOnly) return `(Espaces : "${entry.value}")`;
    return entry.value;
  };

  const formatTriggerText = () => {
    if (selectedEntry) {
      const label = selectedEntry.isEmpty
        ? '(Vide)'
        : selectedEntry.isWhitespaceOnly
          ? '(Espaces)'
          : selectedEntry.value;
      return `${label} (${selectedEntry.count.toLocaleString('fr-FR')})`;
    }

    if (hasOtherActiveFilter) {
      return '-----';
    }

    if (column.totalRows === 0) {
      return 'Aucune ligne de données';
    }

    const emptySuffix =
      column.emptyCount > 0
        ? ` · dont ${column.emptyCount.toLocaleString('fr-FR')} vide${column.emptyCount > 1 ? 's' : ''}`
        : '';

    return `${column.uniqueCount.toLocaleString('fr-FR')} valeur${column.uniqueCount > 1 ? 's' : ''} unique${column.uniqueCount > 1 ? 's' : ''}${emptySuffix}`;
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="flex items-center gap-1.5">
        <button
          ref={triggerRef}
          type="button"
          onClick={toggleOpen}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          aria-label={`Valeurs uniques pour ${column.name}`}
          className={`flex h-9 w-full items-center justify-between gap-2 rounded-lg border px-3 text-left text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 ${
            isOpen
              ? 'border-blue-600 bg-white text-slate-900 shadow-xs'
              : selectedEntry
                ? 'border-blue-600 bg-blue-50/50 text-slate-900 hover:border-blue-700'
                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:text-slate-900'
          }`}
        >
          <span
            className={`truncate ${
              selectedEntry?.isEmpty
                ? 'italic text-amber-800'
                : selectedEntry
                  ? 'font-medium text-slate-900'
                  : hasOtherActiveFilter
                    ? 'font-mono tracking-wider text-slate-400'
                    : 'text-slate-700'
            }`}
          >
            {formatTriggerText()}
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-blue-600' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {selectedEntry && (
          <button
            type="button"
            onClick={() => onSelectValue(null)}
            title="Réinitialiser la sélection"
            aria-label="Réinitialiser la sélection"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {isOpen && (
        <div
          role="listbox"
          aria-label={`Liste des valeurs uniques de ${column.name}`}
          className={`absolute left-0 right-0 z-40 rounded-lg border border-slate-200 bg-white shadow-lg ring-1 ring-slate-900/5 ${
            openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          {/* Dropdown Header: Search & Sort */}
          <div className="border-b border-slate-100 p-2 space-y-2">
            {column.uniqueValues.length > 6 && (
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrer les valeurs (ex: vide)..."
                  className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Effacer le filtre"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-between px-1 text-[11px] text-slate-500">
              <span className="tabular-nums">
                {sortedAndFiltered.length.toLocaleString('fr-FR')} valeur
                {sortedAndFiltered.length > 1 ? 's' : ''}
                {searchQuery ? ' trouvée(s)' : ' unique(s)'}
              </span>
              <button
                type="button"
                onClick={() => setSortMode((m) => (m === 'count' ? 'alpha' : 'count'))}
                className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-blue-700 whitespace-nowrap"
              >
                <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                <span>{sortMode === 'count' ? 'Tri : Occurrences ↓' : 'Tri : A → Z'}</span>
              </button>
            </div>
          </div>

          {/* Values List */}
          <div className="max-h-64 overflow-y-auto py-1">
            {visibleEntries.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-500">
                Aucune valeur ne correspond à « {searchQuery} »
              </div>
            ) : (
              visibleEntries.map((entry, idx) => {
                const isSelected = selectedValue === entry.value;
                return (
                  <button
                    key={`${idx}-${entry.value}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onSelectValue(isSelected ? null : entry.value);
                      setIsOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-blue-50 text-blue-900'
                        : entry.isEmpty
                          ? 'bg-amber-50/40 text-amber-900 hover:bg-amber-50'
                          : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center ${
                          isSelected ? 'text-blue-600' : 'text-transparent'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span
                        className={`truncate ${
                          entry.isEmpty
                            ? 'font-medium italic text-amber-800'
                            : entry.isWhitespaceOnly
                              ? 'font-mono italic text-amber-800'
                              : 'font-mono text-slate-800'
                        }`}
                        title={entry.isEmpty ? '(Vide — aucune valeur)' : entry.value}
                      >
                        {formatEntryLabel(entry)}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 font-mono tabular-nums">
                      <span className="text-[11px] text-slate-400">
                        {entry.percentage.toFixed(1).replace('.', ',')}%
                      </span>
                      <span
                        className={`min-w-[2.5rem] text-right font-semibold ${
                          entry.isEmpty ? 'text-amber-800' : 'text-slate-900'
                        }`}
                      >
                        {entry.count.toLocaleString('fr-FR')}
                      </span>
                    </div>
                  </button>
                );
              })
            )}

            {hasMore && (
              <div className="border-t border-slate-100 px-3 py-2 text-center">
                <button
                  type="button"
                  onClick={() => setRenderLimit((prev) => prev + INITIAL_RENDER_LIMIT)}
                  className="text-xs font-medium text-blue-700 hover:text-blue-800 hover:underline"
                >
                  Afficher {(sortedAndFiltered.length - visibleEntries.length).toLocaleString('fr-FR')} valeurs supplémentaires
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
