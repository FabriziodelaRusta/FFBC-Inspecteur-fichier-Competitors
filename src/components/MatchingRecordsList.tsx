import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { ParsedCsvResult } from '../utils/csvParser';

export interface ActiveColumnFilter {
  columnIndex: number;
  value: string;
}

interface MatchingRecordsListProps {
  parsedCsv: ParsedCsvResult;
  activeFilters: ActiveColumnFilter[];
  trimValues: boolean;
  onClearSelection: () => void;
}

const MAX_DISPLAYED_RECORDS = 100;

function formatValueLabel(value: string): string {
  if (value === '') return '(Vide)';
  if (value.trim() === '') return `(Espaces : "${value}")`;
  return value;
}

export const MatchingRecordsList: React.FC<MatchingRecordsListProps> = ({
  parsedCsv,
  activeFilters,
  trimValues,
  onClearSelection,
}) => {
  const filteredColumnSet = useMemo(() => {
    const set = new Set<number>();
    for (const f of activeFilters) {
      set.add(f.columnIndex);
    }
    return set;
  }, [activeFilters]);

  const matchingRows = useMemo(() => {
    const matches: Array<{ fileLineNumber: number; cells: string[] }> = [];
    for (let i = 0; i < parsedCsv.rows.length; i++) {
      const row = parsedCsv.rows[i];
      let allMatch = true;
      for (let f = 0; f < activeFilters.length; f++) {
        const { columnIndex, value } = activeFilters[f];
        const rawCell = row[columnIndex] ?? '';
        const comparable = trimValues ? rawCell.trim() : rawCell;
        if (comparable !== value) {
          allMatch = false;
          break;
        }
      }
      if (allMatch) {
        matches.push({
          fileLineNumber: i + 2, // Line 1 is the header row
          cells: row,
        });
      }
    }
    return matches;
  }, [parsedCsv.rows, activeFilters, trimValues]);

  if (activeFilters.length === 0) return null;

  const displayedRows = matchingRows.slice(0, MAX_DISPLAYED_RECORDS);
  const isTruncated = matchingRows.length > MAX_DISPLAYED_RECORDS;

  return (
    <section
      aria-label="Enregistrements correspondant aux filtres sélectionnés"
      className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white"
    >
      <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/80 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <h2 className="text-sm font-semibold text-slate-900">
              Enregistrements correspondants
            </h2>
            <span className="font-mono text-xs font-semibold tabular-nums text-blue-700 whitespace-nowrap">
              {matchingRows.length.toLocaleString('fr-FR')} enregistrement
              {matchingRows.length > 1 ? 's' : ''} sur{' '}
              {parsedCsv.dataRowCount.toLocaleString('fr-FR')} · {parsedCsv.columnCount} colonne
              {parsedCsv.columnCount > 1 ? 's' : ''}
            </span>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
            {activeFilters.map((f, idx) => {
              const colName = parsedCsv.columns[f.columnIndex]?.name ?? `Col. ${f.columnIndex + 1}`;
              return (
                <React.Fragment key={f.columnIndex}>
                  {idx > 0 && <span aria-hidden="true">·</span>}
                  <span>
                    <strong className="font-semibold text-slate-900">{colName}</strong> ={' '}
                    <strong
                      className={`font-mono font-medium ${
                        f.value === '' ? 'italic text-amber-800' : 'text-slate-900'
                      }`}
                    >
                      {formatValueLabel(f.value)}
                    </strong>
                  </span>
                </React.Fragment>
              );
            })}
            <span aria-hidden="true">·</span>
            <span className={isTruncated ? 'font-semibold text-amber-700' : 'text-slate-500'}>
              {isTruncated
                ? `Seuls les ${MAX_DISPLAYED_RECORDS} premiers enregistrements sont affichés (sur ${matchingRows.length.toLocaleString('fr-FR')})`
                : `Affichage limité aux ${MAX_DISPLAYED_RECORDS} premiers enregistrements`}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={onClearSelection}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 sm:self-auto whitespace-nowrap"
        >
          <X className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
          <span>Tout effacer</span>
        </button>
      </div>

      {matchingRows.length === 0 ? (
        <div className="px-6 py-10 text-center text-xs text-slate-500">
          Aucun enregistrement ne correspond à cette combinaison de filtres.
        </div>
      ) : (
        <div className="visible-scrollbars max-h-[420px] w-full overflow-scroll">
          <table className="min-w-full w-max border-collapse text-left text-xs">
            <thead className="sticky top-0 z-20 bg-slate-50 text-slate-700 shadow-[inset_0_-1px_0_#e2e8f0]">
              <tr>
                <th className="sticky left-0 z-30 w-16 whitespace-nowrap bg-slate-50 px-3 py-2.5 font-mono font-medium text-slate-500 shadow-[inset_-1px_0_0_#e2e8f0]">
                  Ligne
                </th>
                {parsedCsv.columns.map((col) => (
                  <th
                    key={col.index}
                    className={`whitespace-nowrap px-3.5 py-2.5 font-semibold ${
                      filteredColumnSet.has(col.index)
                        ? 'bg-blue-50 text-blue-900'
                        : 'bg-slate-50'
                    }`}
                  >
                    {col.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayedRows.map((row) => (
                <tr key={row.fileLineNumber} className="group hover:bg-slate-50">
                  <td className="sticky left-0 z-10 whitespace-nowrap bg-white px-3 py-2 font-mono tabular-nums text-slate-400 shadow-[inset_-1px_0_0_#f1f5f9] group-hover:bg-slate-50">
                    {row.fileLineNumber}
                  </td>
                  {parsedCsv.columns.map((col) => {
                    const rawCell = row.cells[col.index] ?? '';
                    const cell = trimValues ? rawCell.trim() : rawCell;
                    const isEmpty = cell === '';
                    const isTarget = filteredColumnSet.has(col.index);
                    return (
                      <td
                        key={col.index}
                        className={`whitespace-nowrap px-3.5 py-2 font-mono ${
                          isTarget
                            ? 'bg-blue-50/40 font-medium text-slate-900'
                            : 'text-slate-700'
                        }`}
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
      )}
    </section>
  );
};
