/** PIN troppo facili da indovinare: tutte cifre uguali, sequenze, ripetizioni, i più usati in assoluto. */
export function weakPin(pin: string): boolean {
  if (/^(\d)\1+$/.test(pin)) return true;
  const asc = '01234567890123', desc = '98765432109876';
  if (asc.includes(pin) || desc.includes(pin)) return true;
  if (/^(\d\d)\1+$/.test(pin) || /^(\d{3})\1$/.test(pin) || /^(\d)\1(\d)\2(\d)\3$/.test(pin)) return true;
  return ['696969', '159753', '147258', '102030', '123321', '159357', '789456'].includes(pin);
}
