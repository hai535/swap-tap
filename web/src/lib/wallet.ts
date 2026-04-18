import { web3Accounts, web3Enable, web3FromAddress } from '@polkadot/extension-dapp';
import { encodeAddress } from '@polkadot/util-crypto';
import type { InjectedAccountWithMeta } from '@polkadot/extension-inject/types';

const APP_NAME = 'TAO Swap';
const BITTENSOR_SS58_PREFIX = 42;

let enabled = false;

export async function connectWallet(): Promise<InjectedAccountWithMeta[]> {
  const exts = await web3Enable(APP_NAME);
  enabled = exts.length > 0;
  if (!enabled) throw new Error('No wallet extension detected. Install Polkadot.js or Talisman.');
  const accounts = await web3Accounts();
  return accounts.map((a) => ({
    ...a,
    address: encodeAddress(a.address, BITTENSOR_SS58_PREFIX),
  }));
}

export async function getSigner(address: string) {
  const injector = await web3FromAddress(address);
  return injector.signer;
}
