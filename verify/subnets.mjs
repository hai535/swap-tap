import { ApiPromise, WsProvider } from '@polkadot/api';

const ENDPOINT = 'wss://entrypoint-finney.opentensor.ai:443';

async function main() {
  const provider = new WsProvider(ENDPOINT);
  const api = await ApiPromise.create({ provider });

  // Try typed runtime call first
  console.log('=== Runtime call namespaces ===');
  const callKeys = Object.keys(api.call || {});
  console.log(callKeys);

  // Try via runtimeApi shortcut
  for (const k of callKeys) {
    const methods = Object.keys(api.call[k] || {});
    if (methods.length) console.log(`${k}:`, methods);
  }

  // Attempt get_all_dynamic_info via state_call
  console.log('\n=== state_call SubnetInfoRuntimeApi_get_all_dynamic_info ===');
  try {
    const hex = await api.rpc.state.call('SubnetInfoRuntimeApi_get_all_dynamic_info', '0x');
    console.log('raw hex length:', hex.length);
    console.log('first 200 chars:', hex.toString().slice(0, 200));
  } catch (e) {
    console.log('state_call failed:', e.message);
  }

  await api.disconnect();
  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });
