export function bytesToStr(arr: number[] | undefined): string {
  if (!arr || !arr.length) return '';
  try {
    return new TextDecoder().decode(new Uint8Array(arr));
  } catch {
    return '';
  }
}

export function hexToStr(hex: string | undefined): string {
  if (!hex || !hex.startsWith('0x')) return '';
  try {
    const bytes = hex.slice(2).match(/.{1,2}/g)?.map((b) => parseInt(b, 16)) ?? [];
    return new TextDecoder().decode(new Uint8Array(bytes));
  } catch {
    return '';
  }
}

export function formatRao(rao: bigint | string | number, decimals = 4): string {
  const v = typeof rao === 'bigint' ? rao : BigInt(String(rao).replace(/,/g, ''));
  const whole = v / 1_000_000_000n;
  const frac = v % 1_000_000_000n;
  const fracStr = frac.toString().padStart(9, '0').slice(0, decimals);
  return `${whole.toString()}.${fracStr}`;
}

export function parseTao(input: string): bigint {
  const trimmed = input.trim();
  if (!trimmed) return 0n;
  if (!/^\d*\.?\d*$/.test(trimmed)) return 0n;
  const [w, f = ''] = trimmed.split('.');
  const fPad = (f + '000000000').slice(0, 9);
  return BigInt(w || '0') * 1_000_000_000n + BigInt(fPad || '0');
}

export function shortAddr(addr: string, pre = 6, suf = 4): string {
  if (!addr || addr.length <= pre + suf + 3) return addr;
  return `${addr.slice(0, pre)}…${addr.slice(-suf)}`;
}

export function formatStake(rao: bigint): string {
  const tao = Number(rao) / 1e9;
  if (tao >= 1_000_000) return `${(tao / 1_000_000).toFixed(2)}M`;
  if (tao >= 1_000) return `${(tao / 1_000).toFixed(1)}K`;
  if (tao >= 1) return tao.toFixed(2);
  return tao.toFixed(4);
}
