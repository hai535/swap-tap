import { ApiPromise, WsProvider } from '@polkadot/api';

const ENDPOINT = 'wss://entrypoint-finney.opentensor.ai:443';

async function main() {
  const api = await ApiPromise.create({ provider: new WsProvider(ENDPOINT) });

  // Probe getMetagraph(netuid=1)
  console.log('=== getMetagraph(1) size probe ===');
  const t0 = Date.now();
  const mg = await api.call.subnetInfoRuntimeApi.getMetagraph(1);
  const dt = Date.now() - t0;
  const j = mg.toJSON();
  console.log('keys:', Object.keys(j));
  console.log('rtt ms:', dt);
  const hex = mg.toHex();
  console.log('scale bytes:', (hex.length - 2) / 2);

  // Check which fields identify validators
  // Typical: hotkeys, coldkeys, active, validator_permit, stake, validator_trust, dividends
  for (const k of Object.keys(j)) {
    const v = j[k];
    if (Array.isArray(v)) {
      console.log(`  ${k}: array len=${v.length}, sample[0]=`, v[0]);
    } else if (typeof v === 'object' && v !== null) {
      console.log(`  ${k}: obj keys=${Object.keys(v).join(',')}`);
    } else {
      console.log(`  ${k}:`, v);
    }
  }

  await api.disconnect();
  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });
