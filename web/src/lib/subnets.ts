import { getApi } from './api';
import { bytesToStr, hexToStr } from './format';

export interface Subnet {
  netuid: number;
  name: string;
  symbol: string;
  priceRaoPerAlpha: bigint;
  taoInRao: bigint;
  alphaInRao: bigint;
  alphaOutRao: bigint;
  ownerHotkey: string;
  logoUrl?: string;
  description?: string;
  subnetUrl?: string;
}

function asBigInt(v: unknown): bigint {
  if (typeof v === 'bigint') return v;
  if (typeof v === 'number') return BigInt(v);
  if (typeof v === 'string') {
    if (v.startsWith('0x')) return BigInt(v);
    return BigInt(v.replace(/,/g, ''));
  }
  return 0n;
}

export async function loadAllSubnets(): Promise<Subnet[]> {
  const api = await getApi();
  const [dyn, prices] = await Promise.all([
    api.call.subnetInfoRuntimeApi.getAllDynamicInfo(),
    api.call.swapRuntimeApi.currentAlphaPriceAll(),
  ]);
  const dj = dyn.toJSON() as any[];
  const pj = prices.toJSON() as Array<{ netuid: number; price: number | string }>;
  const priceMap = new Map(pj.map((p) => [p.netuid, asBigInt(p.price)]));

  return dj
    .filter((s) => s.netuid !== 0)
    .map((s) => ({
      netuid: s.netuid,
      name: bytesToStr(s.subnetName) || `Subnet ${s.netuid}`,
      symbol: bytesToStr(s.tokenSymbol) || '?',
      priceRaoPerAlpha: priceMap.get(s.netuid) ?? 0n,
      taoInRao: asBigInt(s.taoIn),
      alphaInRao: asBigInt(s.alphaIn),
      alphaOutRao: asBigInt(s.alphaOut),
      ownerHotkey: s.ownerHotkey,
      logoUrl: s.subnetIdentity?.logoUrl ? hexToStr(s.subnetIdentity.logoUrl) : undefined,
      description: s.subnetIdentity?.description ? hexToStr(s.subnetIdentity.description) : undefined,
      subnetUrl: s.subnetIdentity?.subnetUrl ? hexToStr(s.subnetIdentity.subnetUrl) : undefined,
    }));
}

export async function simSwapTaoForAlpha(netuid: number, amountRao: bigint): Promise<{ taoAmount: bigint; alphaAmount: bigint } | null> {
  if (amountRao <= 0n) return null;
  const api = await getApi();
  try {
    const r = await api.call.swapRuntimeApi.simSwapTaoForAlpha(netuid, amountRao);
    const j = r.toJSON() as any;
    return {
      taoAmount: asBigInt(j.taoAmount ?? j.tao_amount ?? 0),
      alphaAmount: asBigInt(j.alphaAmount ?? j.alpha_amount ?? 0),
    };
  } catch (e) {
    return null;
  }
}

export async function simSwapAlphaForTao(netuid: number, alphaAmount: bigint): Promise<{ taoAmount: bigint; alphaAmount: bigint } | null> {
  if (alphaAmount <= 0n) return null;
  const api = await getApi();
  try {
    const r = await api.call.swapRuntimeApi.simSwapAlphaForTao(netuid, alphaAmount);
    const j = r.toJSON() as any;
    return {
      taoAmount: asBigInt(j.taoAmount ?? j.tao_amount ?? 0),
      alphaAmount: asBigInt(j.alphaAmount ?? j.alpha_amount ?? 0),
    };
  } catch (e) {
    return null;
  }
}

export async function getAlphaStake(coldkey: string, hotkey: string, netuid: number): Promise<bigint> {
  const api = await getApi();
  try {
    const v = await api.query.subtensorModule.alpha(hotkey, coldkey, netuid);
    return asBigInt(v.toString());
  } catch {
    try {
      const r = await api.call.stakeInfoRuntimeApi.getStakeInfoForHotkeyColdkeyNetuid(hotkey, coldkey, netuid);
      const j = r.toJSON() as any;
      return asBigInt(j?.stake ?? j?.alphaStake ?? 0);
    } catch {
      return 0n;
    }
  }
}

export interface Validator {
  hotkey: string;
  totalStake: bigint;
  rank: number;
}

const validatorCache = new Map<number, { at: number; vals: Validator[] }>();

export async function topValidators(netuid: number, limit = 3): Promise<Validator[]> {
  const cached = validatorCache.get(netuid);
  if (cached && Date.now() - cached.at < 10 * 60_000) return cached.vals;

  const api = await getApi();
  const mg = await api.call.subnetInfoRuntimeApi.getMetagraph(netuid);
  const j = mg.toJSON() as any;

  const hotkeys: string[] = j.hotkeys ?? [];
  const permits: boolean[] = j.validatorPermit ?? [];
  const totalStake: Array<number | string> = j.totalStake ?? [];

  const list: Validator[] = [];
  for (let i = 0; i < hotkeys.length; i++) {
    if (!permits[i]) continue;
    list.push({ hotkey: hotkeys[i], totalStake: asBigInt(totalStake[i] ?? 0), rank: 0 });
  }
  list.sort((a, b) => (b.totalStake > a.totalStake ? 1 : b.totalStake < a.totalStake ? -1 : 0));
  const top = list.slice(0, limit).map((v, i) => ({ ...v, rank: i + 1 }));
  validatorCache.set(netuid, { at: Date.now(), vals: top });
  return top;
}
