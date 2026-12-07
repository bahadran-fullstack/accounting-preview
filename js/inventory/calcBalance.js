export function recalcBalances(card) {
  let balance = 0;
  card.rows.forEach((row) => {
    if (row.in) balance += row.in;
    if (row.out) balance -= row.out;
    row.balance = balance;
  });
  return card;
}
