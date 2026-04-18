import { ApiPromise, WsProvider } from '@polkadot/api';

const ENDPOINT = 'wss://entrypoint-finney.opentensor.ai:443';

function sigOf(api, section, method) {
  const fn = api.tx?.[section]?.[method];
  if (!fn) return null;
  const meta = fn.meta;
  const args = meta.args.map(a => `${a.name.toString()}: ${a.type.toString()}`);
  return { args, docs: meta.docs.map(d => d.toString()).join(' ').trim() };
}

async function main() {
  const provider = new WsProvider(ENDPOINT);
  const api = await ApiPromise.create({ provider });

  const chain = (await api.rpc.system.chain()).toString();
  const version = (await api.rpc.system.version()).toString();
  const rt = api.runtimeVersion;

  console.log('=== CHAIN ===');
  console.log('chain:', chain);
  console.log('node:', version);
  console.log('specName:', rt.specName.toString(), 'specVersion:', rt.specVersion.toNumber());

  const targets = [
    ['subtensorModule', 'addStake'],
    ['subtensorModule', 'addStakeLimit'],
    ['subtensorModule', 'removeStake'],
    ['subtensorModule', 'removeStakeLimit'],
    ['subtensorModule', 'swapStake'],
    ['subtensorModule', 'swapStakeLimit'],
    ['utility', 'batchAll'],
    ['utility', 'batch'],
    ['balances', 'transferKeepAlive'],
  ];

  console.log('\n=== EXTRINSICS ===');
  for (const [s, m] of targets) {
    const info = sigOf(api, s, m);
    if (!info) { console.log(`MISSING: ${s}.${m}`); continue; }
    console.log(`OK  ${s}.${m}(${info.args.join(', ')})`);
  }

  console.log('\n=== RUNTIME APIs ===');
  const apis = api.runtimeVersion.apis.toJSON();
  for (const [hash, ver] of apis) {
    console.log(`  ${hash} v${ver}`);
  }

  console.log('\n=== SUBNET COUNT (if available) ===');
  try {
    const totalNetworks = await api.query.subtensorModule.totalNetworks();
    console.log('totalNetworks:', totalNetworks.toString());
  } catch (e) {
    console.log('totalNetworks query failed:', e.message);
  }

  try {
    const subnetLimit = await api.query.subtensorModule.subnetLimit();
    console.log('subnetLimit:', subnetLimit.toString());
  } catch (e) {
    // ok
  }

  await api.disconnect();
  process.exit(0);
}

main().catch(e => { console.error('FATAL:', e); process.exit(1); });
