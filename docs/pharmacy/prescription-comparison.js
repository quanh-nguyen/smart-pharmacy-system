import { matchesMedicine, medicineLabel, parseMedicine } from '../prescription.js';

export function comparePrescriptions(localText, nationalLabels) {
  const local = localText.split(/\r?\n/).filter(line => line.trim()).map(parseMedicine);
  const national = nationalLabels.map(parseMedicine);
  const remaining = new Set(national.keys());

  const rows = local.map(item => {
    const match = [...remaining].find(index =>
      item.strength && national[index].strength &&
      matchesMedicine(item, national[index]) && matchesMedicine(national[index], item));
    if (match !== undefined) {
      remaining.delete(match);
      return { local: medicineLabel(item), national: medicineLabel(national[match]), status: 'match' };
    }
    return { local: medicineLabel(item), national: '', status: 'local-only' };
  });

  for (const [index, row] of rows.entries()) {
    if (row.status !== 'local-only') continue;
    const nameOnly = { ...local[index], strength: '' };
    const match = [...remaining].find(candidate => matchesMedicine(nameOnly, national[candidate]));
    if (match === undefined) continue;
    remaining.delete(match);
    row.national = medicineLabel(national[match]);
    row.status = local[index].strength && national[match].strength ? 'different-strength' : 'unknown-strength';
  }

  for (const index of remaining) {
    rows.push({ local: '', national: medicineLabel(national[index]), status: 'national-only' });
  }
  return rows;
}
