interface DataTableProps<T> {
  columns: { key: string; label: string }[];
  data: T[];
  renderCell: (item: T, key: string) => React.ReactNode;
  emptyMessage?: string;
}

export default function DataTable<T>({
  columns,
  data,
  renderCell,
  emptyMessage = "No records found.",
}: DataTableProps<T>) {
  if (data.length === 0) {
    return <div className="panel empty-state"><p>{emptyMessage}</p></div>;
  }

  const getId = (item: T): string => {
    const record = item as Record<string, unknown>;
    return String(record.id ?? record.employeeId ?? "");
  };

  return (
    <div className="table-wrapper">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key}>{col.label}</th>
            ))}
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {data.map((item) => (
            <tr key={getId(item)}>
              {columns.map((col) => (
                <td key={col.key}>{renderCell(item, col.key)}</td>
              ))}
              <td>{renderCell(item, "actions")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
