import { ApiPromise, WsProvider } from '@polkadot/api';

const ENDPOINT = 'wss://entrypoint-finney.opentensor.ai:443';

async function main() {
  const api = await ApiPromise.create({ provider: new WsProvider(ENDPOINT) });

  console.log('=== getAllDynamicInfo ===');
  const all = await api.call.subnetInfoRuntimeApi.getAllDynamicInfo();
  const arr = all.toJSON();
  console.log('count:', arr.length);
  console.log('subnet[0] keys:', Object.keys(arr[0]));
  console.log('subnet[0]:', JSON.stringify(arr[0], null, 2));
  console.log('\nsubnet[1]:', JSON.stringify(arr[1], null, 2));
  console.log('\nsubnet[2]:', JSON.stringify(arr[2], null, 2));

  console.log('\n=== currentAlphaPriceAll ===');
  try {
    const prices = await api.call.swapRuntimeApi.currentAlphaPriceAll();
    const pj = prices.toJSON();
    console.log('count:', pj.length);
    console.log('first 3:', pj.slice(0, 3));
  } catch (e) {
    console.log('currentAlphaPriceAll error:', e.message);
  }

  console.log('\n=== simSwapTaoForAlpha subnet 1, 1 TAO ===');
  try {
    const ONE_TAO = 1_000_000_000n;
    const quote = await api.call.swapRuntimeApi.simSwapTaoForAlpha(1, ONE_TAO);
    console.log('quote raw:', quote.toHuman());
    console.log('quote json:', quote.toJSON());
  } catch (e) {
    console.log('simSwap error:', e.message);
  }

  console.log('\n=== getStakeFee ===');
  try {
    const meta = api.call.stakeInfoRuntimeApi.getStakeFee.meta;
    console.log('args:', meta.args.map(a => `${a.name.toString()}: ${a.type.toString()}`));
    console.log('ret:', meta.type?.toString());
  } catch (e) {
    console.log('no meta:', e.message);
  }

  await api.disconnect();
  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });
