// Format internal identifiers for display without changing stored values.
export function displayRecordReference(value, fallbackPrefix = '') {
  const reference = String(value ?? '');
  const match = /^(?:([A-Z][A-Z0-9]{1,15})-)?([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}([0-9a-f]{8})$/i.exec(reference);
  if (!match || (!fallbackPrefix && !/^(CREDIT|REV)$/i.test(match[1] || ''))) return reference;
  const prefix = match[1]?.toUpperCase() || fallbackPrefix || match[2].toUpperCase();
  return prefix + '-' + match[3].toUpperCase();
}
