export function filterCardByDate(card, startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);

  const filteredRows = card.rows.filter((row) => {
    const rowDate = new Date(row.date);
    return rowDate >= start && rowDate <= end;
  });

  return { ...card, rows: filteredRows };
}
