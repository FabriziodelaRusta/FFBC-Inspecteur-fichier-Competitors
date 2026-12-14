import React, { useMemo } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  buildColumnSummaryForRows,
  ColumnSummary,
  ParsedCsvResult,
} from '../utils/csvParser';
import { ColumnValueDropdown } from './ColumnValueDropdown';

export interface FilterCriterion {
  id: string;
  columnIndex: number | null;
  value: string | null;
}

interface MultiLevelFilterPanelProps {
  parsedCsv: ParsedCsvResult;
  trimValues: boolean;
  filters: FilterCriterion[];
  onAddFilter: () => void;
  onUpdateFilterColumn: (id: string, columnIndex: number | null) => void;
  onUpdateFilterValue: (id: string, value: string | null) => void;
  onRemoveFilter: (id: string) => void;
  onClearAll: () => void;
}

export const MultiLevelFilterPanel: React.FC<MultiLevelFilterPanelProps> = ({
  parsedCsv,
  trimValues,
  filters,
  onAddFilter,
  onUpdateFilterColumn,
  onUpdateFilterValue,
  onRemoveFilter,
  onClearAll,
}) => {
  const usedColumnIndices = useMemo(() => {
    const set = new Set<number>();
    for (const f of filters) {
      if (f.columnIndex !== null) {
        set.add(f.columnIndex);
      }
    }
    return set;
  }, [filters]);

  const canAddMore = usedColumnIndices.size < parsedCsv.columnCount && filters.length < parsedCsv.columnCount;

  // Compute cascading subset of rows and dynamic summaries per filter level
  const levelData = useMemo(() => {
    let runningRows = parsedCsv.rows;
    const result: Array<{
      criterion: FilterCriterion;
      availableColumns: ColumnSummary[];
      dynamicColumn: ColumnSummary | null;
      matchingCountAfter: number;
    }> = [];

    for (const criterion of filters) {
      const availableColumns = parsedCsv.columns.filter((col) => {
        if (col.index === criterion.columnIndex) return true;
        return !usedColumnIndices.has(col.index);
      });

      let dynamicColumn: ColumnSummary | null = null;
      let nextRows = runningRows;

      if (criterion.columnIndex !== null) {
        const baseCol = parsedCsv.columns[criterion.columnIndex];
        if (baseCol) {
          dynamicColumn = buildColumnSummaryForRows(runningRows, baseCol, trimValues);

          // If user has a value selected from an earlier state that now has 0 rows, keep it selectable/visible
          if (
            criterion.value !== null &&
            !dynamicColumn.uniqueValues.some((u) => u.value === criterion.value)
          ) {
            dynamicColumn = {
              ...dynamicColumn,
              uniqueCount: dynamicColumn.uniqueCount + 1,
              uniqueValues: [
                ...dynamicColumn.uniqueValues,
                {
                  value: criterion.value,
                  count: 0,
                  percentage: 0,
                  isEmpty: criterion.value === '',
                  isWhitespaceOnly: criterion.value !== '' && criterion.value.trim() === '',
                },
              ],
            };
          }

          if (criterion.value !== null) {
            const targetCol = criterion.columnIndex;
            const targetVal = criterion.value;
            nextRows = runningRows.filter((row) => {
              const rawCell = row[targetCol] ?? '';
              const comparable = trimValues ? rawCell.trim() : rawCell;
              return comparable === targetVal;
            });
          }
        }
      }

      result.push({
        criterion,
        availableColumns,
        dynamicColumn,
        matchingCountAfter: nextRows.length,
      });

      runningRows = nextRows;
    }

    return { levels: result, finalCount: runningRows.length };
  }, [parsedCsv.rows, parsedCsv.columns, filters, usedColumnIndices, trimValues]);

  const completedCount = filters.filter(
    (f) => f.columnIndex !== null && f.value !== null
  ).length;

  return (
    <aside
      aria-label="Filtres multiniveaux"
      className="w-full shrink-0 rounded-xl border border-slate-200 bg-white lg:w-[320px] lg:sticky lg:top-6"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-3 rounded-t-xl">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Filtres multiniveaux</h2>
          <p className="text-[11px] text-slate-500 tabular-nums">
            {completedCount > 0
              ? `${completedCount} niveau${completedCount > 1 ? 'x' : ''} actif${completedCount > 1 ? 's' : ''} · ${levelData.finalCount.toLocaleString('fr-FR')} résultat${levelData.finalCount > 1 ? 's' : ''}`
              : 'Sélection croisée par colonnes'}
          </p>
        </div>

        {filters.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-800 whitespace-nowrap"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
            <span>Réinitialiser</span>
          </button>
        )}
      </div>

      <div className="p-4 space-y-3">
        {filters.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-4 py-5 text-center">
            <p className="text-xs leading-relaxed text-slate-600">
              Choisissez une valeur dans une liste déroulante ou ajoutez un filtre ci-dessous.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {levelData.levels.map(
              ({ criterion, availableColumns, dynamicColumn, matchingCountAfter }, idx) => (
                <div
                  key={criterion.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/40 p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700 tabular-nums">
                      Niveau {idx + 1}
                    </span>
                    <div className="flex items-center gap-2">
                      {criterion.columnIndex !== null && criterion.value !== null && (
                        <span className="font-mono text-[11px] tabular-nums text-slate-500">
                          {matchingCountAfter.toLocaleString('fr-FR')} ligne
                          {matchingCountAfter > 1 ? 's' : ''}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveFilter(criterion.id)}
                        title="Supprimer ce filtre"
                        aria-label={`Supprimer le filtre niveau ${idx + 1}`}
                        className="flex h-6 w-6 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Column Selector (excludes columns already used in other levels) */}
                  <div>
                    <label
                      htmlFor={`filter-col-${criterion.id}`}
                      className="mb-1 block text-[11px] font-medium text-slate-500"
                    >
                      Colonne
                    </label>
                    <select
                      id={`filter-col-${criterion.id}`}
                      value={criterion.columnIndex === null ? '' : String(criterion.columnIndex)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        onUpdateFilterColumn(
                          criterion.id,
                          raw === '' ? null : Number(raw)
                        );
                      }}
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="">-- Choisir une colonne --</option>
                      {availableColumns.map((col) => (
                        <option key={col.index} value={col.index}>
                          {String(col.index + 1).padStart(2, '0')}. {col.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Value Selector */}
                  {dynamicColumn && (
                    <div>
                      <span className="mb-1 block text-[11px] font-medium text-slate-500">
                        Valeur
                      </span>
                      <ColumnValueDropdown
                        column={dynamicColumn}
                        selectedValue={criterion.value}
                        onSelectValue={(val) => onUpdateFilterValue(criterion.id, val)}
                      />
                    </div>
                  )}
                </div>
              )
            )}
          </div>
        )}

        {/* Add Filter (+) Button */}
        {canAddMore ? (
          <button
            type="button"
            onClick={onAddFilter}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/50 px-3 text-xs font-semibold text-blue-700 transition-colors hover:border-blue-300 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Ajouter un filtre</span>
          </button>
        ) : (
          <p className="text-center text-[11px] text-slate-500">
            Toutes les colonnes du fichier sont déjà filtrées.
          </p>
        )}
      </div>
    </aside>
  );
};
