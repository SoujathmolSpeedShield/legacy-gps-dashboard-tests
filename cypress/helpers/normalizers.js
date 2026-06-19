export function normalize(value) {
  return String(value ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

export function normalizeLower(value) {
  return normalize(value).toLowerCase();
}

export function toUiDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return normalize(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()}`;
}

export function hhmmss(seconds) {
  if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) return '';
  const s = Math.max(0, Number(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return [h, m, sec].map((n) => String(n).padStart(2, '0')).join(':');
}

export function statusText(statusCode) {
  const map = {
    0: 'Unavailable',
    1: 'Available',
    2: 'In Use',
    3: 'Offline',
    4: 'Unknown',
    5: 'Fault'
  };
  return map[Number(statusCode)] || String(statusCode ?? '');
}

export function expectTextContains(actual, expected, label) {
  const a = normalizeLower(actual);
  const e = normalizeLower(expected);
  if (!e) return;
  expect(a, label).to.include(e);
}
