import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  FileSpreadsheet,
  Search,
  Table2,
  Upload,
  X,
} from 'lucide-react';
import { ColumnValueDropdown } from './components/ColumnValueDropdown';
import {
  ActiveColumnFilter,
  MatchingRecordsList,
} from './components/MatchingRecordsList';
import {
  FilterCriterion,
  MultiLevelFilterPanel,
} from './components/MultiLevelFilterPanel';
import {
  analyzeCsvText,
  decodeFileBuffer,
  DelimiterOption,
  formatDelimiterLabel,
  SAMPLE_COMPETITORS_CSV,
} from './utils/csvParser';

type ColumnSortMode = 'file' | 'name' | 'emptyDesc' | 'uniqueAsc';
type ViewTab = 'columns' | 'preview';

interface LoadedFileSource {
  fileName: string;
  fileSize: number;
  encoding: string;
  rawText: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2).replace('.', ',')} Mo`;
}

function createFilterId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function App() {
  const [sourceFile, setSourceFile] = useState<LoadedFileSource | null>(null);
  const [delimiterOption, setDelimiterOption] = useState<DelimiterOption>('auto');
  const [trimValues, setTrimValues] = useState<boolean>(false);
  const [columnSearch, setColumnSearch] = useState<string>('');
  const [columnSort, setColumnSort] = useState<ColumnSortMode>('file');
  const [filters, setFilters] = useState<FilterCriterion[]>([]);
  const [activeTab, setActiveTab] = useState<ViewTab>('columns');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const parsedCsv = useMemo(() => {
    if (!sourceFile) return null;
    return analyzeCsvText({
      text: sourceFile.rawText,
      fileName: sourceFile.fileName,
      fileSize: sourceFile.fileSize,
      encoding: sourceFile.encoding,
      delimiterOption,
      trimValues,
    });
  }, [sourceFile, delimiterOption, trimValues]);

  const handleFile = useCallback(async (file: File) => {
    setErrorMessage(null);
    setIsLoading(true);
    try {
      const { text, encoding } = await decodeFileBuffer(file);
      if (text.trim().length === 0) {
        setErrorMessage(`Le fichier « ${file.name} » est vide.`);
        setIsLoading(false);
        return;
      }

      setSourceFile({
        fileName: file.name,
        fileSize: file.size,
        encoding,
        rawText: text,
      });
      setDelimiterOption('auto');
      setFilters([]);
      setColumnSearch('');
      setActiveTab('columns');
    } catch {
      setErrorMessage(`Impossible de lire le fichier « ${file.name} ».`);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadSampleFile = useCallback(() => {
    setErrorMessage(null);
    setSourceFile({
      fileName: 'Competitors_FFBC_exemple.csv',
      fileSize: new Blob([SAMPLE_COMPETITORS_CSV]).size,
      encoding: 'UTF-8',
      rawText: SAMPLE_COMPETITORS_CSV,
    });
    setDelimiterOption('auto');
    setFilters([]);
    setColumnSearch('');
    setActiveTab('columns');
  }, []);

  const onFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFile(file);
    }
    e.target.value = '';
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const onDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFile(file);
    }
  };

  const filteredColumns = useMemo(() => {
    if (!parsedCsv) return [];
    let list = parsedCsv.columns;

    if (columnSearch.trim() !== '') {
      const q = columnSearch.trim().toLowerCase();
      list = list.filter((col) => col.name.toLowerCase().includes(q));
    }

    if (columnSort === 'name') {
      list = [...list].sort((a, b) =>
        a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true })
      );
    } else if (columnSort === 'emptyDesc') {
      list = [...list].sort((a, b) => b.emptyCount - a.emptyCount || a.index - b.index);
    } else if (columnSort === 'uniqueAsc') {
      list = [...list].sort((a, b) => a.uniqueCount - b.uniqueCount || a.index - b.index);
    }

    return list;
  }, [parsedCsv, columnSearch, columnSort]);

  const columnsWithEmptyCount = useMemo(() => {
    if (!parsedCsv) return 0;
    return parsedCsv.columns.filter((c) => c.emptyCount > 0).length;
  }, [parsedCsv]);

  const previewRows = useMemo(() => {
    if (!parsedCsv) return [];
    return parsedCsv.rows.slice(0, 100);
  }, [parsedCsv]);

  const activeFilters = useMemo<ActiveColumnFilter[]>(
    () =>
      filters
        .filter(
          (f): f is FilterCriterion & { columnIndex: number; value: string } =>
            f.columnIndex !== null && f.value !== null
        )
        .map((f) => ({ columnIndex: f.columnIndex, value: f.value })),
    [filters]
  );

  const handleColumnDropdownSelect = useCallback(
    (columnIndex: number, value: string | null) => {
      setFilters((prev) => {
        if (value === null) {
          return prev.filter((f) => f.columnIndex !== columnIndex);
        }
        const existingIndex = prev.findIndex((f) => f.columnIndex === columnIndex);
        if (existingIndex !== -1) {
          return prev.map((f, idx) =>
            idx === existingIndex ? { ...f, value } : f
          );
        }
        return [...prev, { id: createFilterId(), columnIndex, value }];
      });
    },
    []
  );

  const handleAddFilter = useCallback(() => {
    setFilters((prev) => {
      if (parsedCsv && prev.length >= parsedCsv.columnCount) return prev;
      return [...prev, { id: createFilterId(), columnIndex: null, value: null }];
    });
  }, [parsedCsv]);

  const handleUpdateFilterColumn = useCallback(
    (id: string, columnIndex: number | null) => {
      setFilters((prev) => {
        if (
          columnIndex !== null &&
          prev.some((f) => f.id !== id && f.columnIndex === columnIndex)
        ) {
          return prev;
        }
        return prev.map((f) =>
          f.id === id ? { ...f, columnIndex, value: null } : f
        );
      });
    },
    []
  );

  const handleUpdateFilterValue = useCallback(
    (id: string, value: string | null) => {
      setFilters((prev) =>
        prev.map((f) => (f.id === id ? { ...f, value } : f))
      );
    },
    []
  );

  const handleRemoveFilter = useCallback((id: string) => {
    setFilters((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const handleClearAllFilters = useCallback(() => {
    setFilters([]);
  }, []);

  return (
    <div
      className="min-h-screen bg-slate-50 text-slate-900"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.txt,.tsv,text/csv,text/plain"
        onChange={onFileInputChange}
        className="sr-only"
      />

      {/* Drag Overlay */}
      {isDragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-blue-950/20 backdrop-blur-[1px]">
          <div className="rounded-xl border-2 border-dashed border-blue-600 bg-white px-8 py-6 text-center shadow-lg">
            <Upload className="mx-auto h-7 w-7 text-blue-600" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-slate-900">
              Déposez votre fichier CSV pour l’analyser
            </p>
          </div>
        </div>
      )}

      {/* Top Bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between gap-8 px-4 sm:px-6">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            FFBC — Inspecteur CSV
          </span>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{parsedCsv ? 'Charger un autre CSV' : 'Importer un fichier CSV'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6">
        {errorMessage && (
          <div
            role="alert"
            className="mb-6 flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              aria-label="Fermer le message d'erreur"
              className="text-red-600 hover:text-red-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {!parsedCsv ? (
          /* Empty State: File Upload Dropzone */
          <section className="mx-auto mt-6 max-w-3xl">
            <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-10">
              <div className="max-w-xl">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                  Vérification des colonnes et valeurs d’un fichier CSV
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Importez un export (ex. fichier Competitors) pour afficher immédiatement le nombre
                  de lignes, la liste de toutes les colonnes de la première ligne et le décompte
                  exact des valeurs uniques, cellules vides comprises.
                </p>
              </div>

              <div
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className="mt-6 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 px-6 py-12 text-center transition-colors hover:border-blue-500 hover:bg-blue-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700">
                  <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-4 text-sm font-semibold text-slate-900">
                  {isLoading
                    ? 'Lecture du fichier en cours...'
                    : 'Glissez-déposez votre fichier CSV ici, ou cliquez pour parcourir'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Traitement 100 % local dans le navigateur · UTF-8 et Windows-1252 · Séparateurs ; ,
                  Tab |
                </p>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
                <span className="text-xs text-slate-500">
                  Besoin de tester rapidement le comportement ?
                </span>
                <button
                  type="button"
                  onClick={loadSampleFile}
                  className="text-xs font-semibold text-blue-700 hover:text-blue-800 hover:underline whitespace-nowrap"
                >
                  Charger un fichier exemple Competitors
                </button>
              </div>
            </div>
          </section>
        ) : (
          /* Loaded Workspace */
          <div className="space-y-6">
            {/* File Name + Row Count right beside it */}
            <section className="rounded-xl border border-slate-200 bg-white px-5 py-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h1 className="truncate text-xl font-bold tracking-tight text-slate-900">
                      {parsedCsv.fileName}
                    </h1>
                    <span className="font-mono text-base font-semibold tabular-nums text-blue-700 whitespace-nowrap">
                      {parsedCsv.dataRowCount.toLocaleString('fr-FR')} ligne
                      {parsedCsv.dataRowCount > 1 ? 's' : ''}
                    </span>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span className="tabular-nums">
                      {parsedCsv.totalFileLines.toLocaleString('fr-FR')} lignes au total (en-tête
                      inclus)
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {parsedCsv.columnCount.toLocaleString('fr-FR')} colonne
                      {parsedCsv.columnCount > 1 ? 's' : ''}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Séparateur : {formatDelimiterLabel(parsedCsv.usedDelimiter)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {parsedCsv.encoding} ({formatBytes(parsedCsv.fileSize)})
                    </span>
                    {columnsWithEmptyCount > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-amber-700 tabular-nums">
                          {columnsWithEmptyCount} colonne
                          {columnsWithEmptyCount > 1 ? 's' : ''} avec cellules vides
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* View Mode Switch */}
                <div className="flex items-center gap-1 self-start rounded-lg bg-slate-100 p-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('columns')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      activeTab === 'columns'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Colonnes ({parsedCsv.columnCount})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('preview')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      activeTab === 'preview'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Aperçu tableau</span>
                  </button>
                </div>
              </div>

              {/* Parsing Options & Column Filter Bar */}
              {activeTab === 'columns' && (
                <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex flex-1 flex-wrap items-center gap-3">
                    <div className="relative min-w-[220px] flex-1 max-w-sm">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={columnSearch}
                        onChange={(e) => setColumnSearch(e.target.value)}
                        placeholder="Filtrer par nom de colonne..."
                        className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                      {columnSearch && (
                        <button
                          type="button"
                          onClick={() => setColumnSearch('')}
                          aria-label="Effacer la recherche de colonne"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="delimiter-select"
                        className="text-xs text-slate-500 whitespace-nowrap"
                      >
                        Séparateur
                      </label>
                      <select
                        id="delimiter-select"
                        value={delimiterOption}
                        onChange={(e) => {
                          setDelimiterOption(e.target.value as DelimiterOption);
                          setFilters([]);
                        }}
                        className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                      >
                        <option value="auto">
                          Auto ({parsedCsv.detectedDelimiter === '\t' ? 'Tab' : parsedCsv.detectedDelimiter})
                        </option>
                        <option value=";">Point-virgule (;)</option>
                        <option value=",">Virgule (,)</option>
                        <option value={'\t'}>Tabulation (Tab)</option>
                        <option value="|">Barre verticale (|)</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <select
                        aria-label="Trier les colonnes"
                        value={columnSort}
                        onChange={(e) => setColumnSort(e.target.value as ColumnSortMode)}
                        className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                      >
                        <option value="file">Ordre du fichier (1 → N)</option>
                        <option value="name">Nom de colonne (A → Z)</option>
                        <option value="emptyDesc">Plus de valeurs vides ↓</option>
                        <option value="uniqueAsc">Moins de valeurs uniques ↑</option>
                      </select>
                    </div>
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600 select-none whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={trimValues}
                      onChange={(e) => {
                        setTrimValues(e.target.checked);
                        setFilters([]);
                      }}
                      className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                    />
                    <span>Ignorer espaces début/fin</span>
                  </label>
                </div>
              )}
            </section>

            {/* Primary View: Left Multi-Level Filter Panel + Columns + Matching Records Below */}
            {activeTab === 'columns' ? (
              <div className="flex flex-col items-start gap-6 lg:flex-row">
                <MultiLevelFilterPanel
                  parsedCsv={parsedCsv}
                  trimValues={trimValues}
                  filters={filters}
                  onAddFilter={handleAddFilter}
                  onUpdateFilterColumn={handleUpdateFilterColumn}
                  onUpdateFilterValue={handleUpdateFilterValue}
                  onRemoveFilter={handleRemoveFilter}
                  onClearAll={handleClearAllFilters}
                />

                <div className="w-full min-w-0 flex-1 space-y-6">
                  <section className="rounded-xl border border-slate-200 bg-white">
                    {/* Table Header */}
                    <div className="hidden grid-cols-[3.5rem_minmax(160px,1.1fr)_minmax(240px,1.5fr)_minmax(140px,0.7fr)] items-center gap-4 rounded-t-xl border-b border-slate-200 bg-slate-50/80 px-5 py-2.5 text-xs font-semibold text-slate-600 md:grid">
                      <span>#</span>
                      <span>
                        Nom de la colonne ({parsedCsv.columnCount}{' '}
                        {parsedCsv.columnCount > 1 ? 'colonnes' : 'colonne'})
                      </span>
                      <span>Valeurs uniques et occurrences</span>
                      <span className="text-right">État de remplissage</span>
                    </div>

                    {filteredColumns.length === 0 ? (
                      <div className="px-6 py-12 text-center text-sm text-slate-500">
                        Aucune colonne ne correspond au filtre « {columnSearch} ».
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {filteredColumns.map((column) => {
                          const matchingFilter = filters.find(
                            (f) => f.columnIndex === column.index && f.value !== null
                          );
                          const isSelectedColumn = Boolean(matchingFilter);
                          const hasOtherActiveFilter =
                            activeFilters.length > 0 && !isSelectedColumn;

                          return (
                            <div
                              key={column.index}
                              className={`grid grid-cols-1 items-center gap-3 px-5 py-2.5 transition-colors md:grid-cols-[3.5rem_minmax(160px,1.1fr)_minmax(240px,1.5fr)_minmax(140px,0.7fr)] md:gap-4 ${
                                isSelectedColumn ? 'bg-blue-50/25' : 'hover:bg-slate-50/60'
                              }`}
                            >
                              {/* Column Number */}
                              <div className="flex items-center justify-between md:block">
                                <span className="font-mono text-xs tabular-nums text-slate-400">
                                  {String(column.index + 1).padStart(2, '0')}
                                </span>
                                <span className="text-xs font-medium tabular-nums md:hidden">
                                  {column.emptyCount > 0 ? (
                                    <span className="text-amber-700">
                                      {column.emptyCount.toLocaleString('fr-FR')} vide
                                      {column.emptyCount > 1 ? 's' : ''}
                                    </span>
                                  ) : (
                                    <span className="text-emerald-700">Complet</span>
                                  )}
                                </span>
                              </div>

                              {/* Column Header Name (1st row) */}
                              <div className="min-w-0">
                                <div
                                  className={`truncate text-sm font-semibold ${
                                    column.hasEmptyHeader
                                      ? 'italic text-red-700'
                                      : 'text-slate-900'
                                  }`}
                                  title={column.name}
                                >
                                  {column.name}
                                </div>
                                {column.whitespaceOnlyCount > 0 && (
                                  <p className="mt-0.5 text-[11px] tabular-nums text-amber-700">
                                    dont {column.whitespaceOnlyCount.toLocaleString('fr-FR')} avec
                                    espaces uniquement
                                  </p>
                                )}
                              </div>

                              {/* Unique Values Dropdown with Occurrences (including empty) */}
                              <div className="min-w-0">
                                <ColumnValueDropdown
                                  column={column}
                                  selectedValue={matchingFilter?.value ?? null}
                                  hasOtherActiveFilter={hasOtherActiveFilter}
                                  onSelectValue={(val) =>
                                    handleColumnDropdownSelect(column.index, val)
                                  }
                                />
                              </div>

                              {/* Summary Stats (Right-aligned, unboxed text, zero pills) */}
                              <div className="hidden text-right text-xs tabular-nums md:block">
                                <div className="font-medium text-slate-700">
                                  {column.uniqueCount.toLocaleString('fr-FR')} unique
                                  {column.uniqueCount > 1 ? 's' : ''}
                                </div>
                                <div
                                  className={`mt-0.5 ${
                                    column.emptyCount > 0
                                      ? 'font-medium text-amber-700'
                                      : 'text-emerald-700'
                                  }`}
                                >
                                  {column.emptyCount > 0
                                    ? `${column.emptyCount.toLocaleString('fr-FR')} vide${column.emptyCount > 1 ? 's' : ''}`
                                    : '0 vide (complet)'}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Matching Records List directly below the column fields */}
                  {activeFilters.length > 0 && (
                    <MatchingRecordsList
                      parsedCsv={parsedCsv}
                      activeFilters={activeFilters}
                      trimValues={trimValues}
                      onClearSelection={handleClearAllFilters}
                    />
                  )}
                </div>
              </div>
            ) : (
              /* Raw Table Preview Tab */
              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-600">
                  <span>
                    Aperçu des {previewRows.length.toLocaleString('fr-FR')} premières lignes sur{' '}
                    {parsedCsv.dataRowCount.toLocaleString('fr-FR')}
                  </span>
                </div>
                <div className="visible-scrollbars max-h-[60vh] w-full overflow-scroll">
                  <table className="min-w-full w-max border-collapse text-left text-xs">
                    <thead className="sticky top-0 z-10 bg-slate-50 text-slate-700 shadow-[inset_0_-1px_0_#e2e8f0]">
                      <tr>
                        <th className="w-16 whitespace-nowrap px-3 py-2.5 font-mono font-medium text-slate-400">
                          Ligne
                        </th>
                        {parsedCsv.columns.map((col) => (
                          <th
                            key={col.index}
                            className="max-w-[220px] truncate whitespace-nowrap px-3 py-2.5 font-semibold"
                            title={col.name}
                          >
                            {col.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {previewRows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50/80">
                          <td className="whitespace-nowrap px-3 py-2 font-mono tabular-nums text-slate-400">
                            {rIdx + 2}
                          </td>
                          {parsedCsv.columns.map((col) => {
                            const rawCell = row[col.index] ?? '';
                            const cell = trimValues ? rawCell.trim() : rawCell;
                            const isEmpty = cell === '';
                            return (
                              <td
                                key={col.index}
                                className="max-w-[220px] truncate px-3 py-2 font-mono text-slate-700"
                                title={isEmpty ? '(Vide)' : cell}
                              >
                                {isEmpty ? (
                                  <span className="italic text-amber-700">(Vide)</span>
                                ) : (
                                  cell
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
