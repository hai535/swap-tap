import { ApiPromise, WsProvider } from '@polkadot/api';
import { RPC_ENDPOINT } from './config';

let _api: ApiPromise | null = null;
let _pending: Promise<ApiPromise> | null = null;

export async function getApi(): Promise<ApiPromise> {
  if (_api && _api.isConnected) return _api;
  if (_pending) return _pending;
  _pending = (async () => {
    const provider = new WsProvider(RPC_ENDPOINT);
    const api = await ApiPromise.create({ provider });
    _api = api;
    _pending = null;
    return api;
  })();
  return _pending;
}
