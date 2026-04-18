import { getApi } from './api';
import { getSigner } from './wallet';
import { FEE_RATE_BPS, BPS_DENOM, FEE_RECIPIENT } from './config';
import type { ISubmittableResult } from '@polkadot/types/types';

export type SwapDirection = 'buy' | 'sell';

export interface BuyParams {
  kind: 'buy';
  from: string;
  netuid: number;
  hotkey: string;
  totalTaoRao: bigint;
  expectedAlpha: bigint;
  slippageBps: number;
}

export interface SellParams {
  kind: 'sell';
  from: string;
  netuid: number;
  hotkey: string;
  alphaRao: bigint;
  expectedTao: bigint;
  slippageBps: number;
}

export type SwapParams = BuyParams | SellParams;

export function splitFee(totalRao: bigint): { fee: bigint; swap: bigint } {
  const fee = (totalRao * FEE_RATE_BPS) / BPS_DENOM;
  return { fee, swap: totalRao - fee };
}

export function feeOn(amountRao: bigint): bigint {
  return (amountRao * FEE_RATE_BPS) / BPS_DENOM;
}

// For buy: limit = max TAO per alpha = swapTao / alphaFloor
export function limitPriceBuy(swapTao: bigint, expectedAlpha: bigint, slippageBps: number): bigint {
  if (expectedAlpha <= 0n) return 0n;
  const alphaFloor = (expectedAlpha * BigInt(10_000 - slippageBps)) / 10_000n;
  if (alphaFloor <= 0n) return 0n;
  return (swapTao * 1_000_000_000n) / alphaFloor;
}

// For sell: limit = min TAO per alpha = taoFloor / alpha
export function limitPriceSell(alphaAmount: bigint, expectedTao: bigint, slippageBps: number): bigint {
  if (alphaAmount <= 0n) return 0n;
  const taoFloor = (expectedTao * BigInt(10_000 - slippageBps)) / 10_000n;
  return (taoFloor * 1_000_000_000n) / alphaAmount;
}

export type SwapStatus =
  | { kind: 'signing' }
  | { kind: 'broadcasting' }
  | { kind: 'inBlock'; hash: string }
  | { kind: 'finalized'; hash: string }
  | { kind: 'error'; message: string };

export async function executeSwap(
  params: SwapParams,
  onStatus: (s: SwapStatus) => void,
): Promise<void> {
  const api = await getApi();
  let batch;

  if (params.kind === 'buy') {
    const { fee, swap } = splitFee(params.totalTaoRao);
    const limit = limitPriceBuy(swap, params.expectedAlpha, params.slippageBps);
    const feeCall = api.tx.balances.transferKeepAlive(FEE_RECIPIENT, fee);
    const stakeCall = api.tx.subtensorModule.addStakeLimit(
      params.hotkey,
      params.netuid,
      swap,
      limit,
      false,
    );
    batch = api.tx.utility.batchAll([feeCall, stakeCall]);
  } else {
    const fee = feeOn(params.expectedTao);
    const limit = limitPriceSell(params.alphaRao, params.expectedTao, params.slippageBps);
    const unstakeCall = api.tx.subtensorModule.removeStakeLimit(
      params.hotkey,
      params.netuid,
      params.alphaRao,
      limit,
      false,
    );
    const feeCall = api.tx.balances.transferKeepAlive(FEE_RECIPIENT, fee);
    batch = api.tx.utility.batchAll([unstakeCall, feeCall]);
  }

  const signer = await getSigner(params.from);
  onStatus({ kind: 'signing' });

  return new Promise<void>((resolve, reject) => {
    batch
      .signAndSend(params.from, { signer }, (result: ISubmittableResult) => {
        if (result.status.isReady) onStatus({ kind: 'broadcasting' });
        if (result.status.isInBlock) {
          onStatus({ kind: 'inBlock', hash: result.status.asInBlock.toHex() });
        }
        if (result.status.isFinalized) {
          const hash = result.status.asFinalized.toHex();
          const failed = result.events.find((e) =>
            api.events.system.ExtrinsicFailed.is(e.event),
          );
          if (failed) {
            const dispatchError = (failed.event.data as any).dispatchError;
            let msg = 'Extrinsic failed';
            if (dispatchError?.isModule) {
              try {
                const decoded = api.registry.findMetaError(dispatchError.asModule);
                msg = `${decoded.section}.${decoded.name}: ${decoded.docs.join(' ')}`;
              } catch {}
            }
            onStatus({ kind: 'error', message: msg });
            reject(new Error(msg));
          } else {
            onStatus({ kind: 'finalized', hash });
            resolve();
          }
        }
        if (result.isError) {
          onStatus({ kind: 'error', message: 'Submission error' });
          reject(new Error('Submission error'));
        }
      })
      .catch((e: Error) => {
        onStatus({ kind: 'error', message: e.message });
        reject(e);
      });
  });
}
