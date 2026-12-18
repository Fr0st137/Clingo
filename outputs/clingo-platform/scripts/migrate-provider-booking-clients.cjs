const fs = require('node:fs'), path = require('node:path'), { randomUUID } = require('node:crypto');
require('reflect-metadata');
const apiRequire = require('node:module').createRequire(path.resolve(__dirname, '../apps/api/package.json'));
const { DataSource, In } = apiRequire('typeorm');
const { ProviderAccountEntity } = require('../apps/api/dist/provider/provider.entity');
const { ProviderClientEntity } = require('../apps/api/dist/provider/provider-clients.entity');
const { ProviderProfileEntity } = require('../apps/api/dist/dashboard/provider-profile.entity');
const { OrderEntity } = require('../apps/api/dist/dashboard/order.entity');
const { ensureBookingClient } = require('../apps/api/dist/provider/provider-booking-client');
function clientSource() {
  const host = process.env.POSTGRES_HOST ?? '127.0.0.1';
  if (!['localhost', '127.0.0.1'].includes(host)) throw Error('Local migration runner only.');
  return new DataSource({ type: 'postgres', host, port: Number(process.env.POSTGRES_PORT ?? 55432), database: process.env.POSTGRES_DB ?? 'clingo', username: process.env.POSTGRES_USER ?? 'clingo', password: process.env.POSTGRES_PASSWORD ?? 'clingo', entities: [ProviderAccountEntity, ProviderClientEntity, ProviderProfileEntity, OrderEntity], synchronize: false, logging: false });
}
async function backfillBookingClients(source, accountIds) {
  if (accountIds !== undefined && (!Array.isArray(accountIds) || accountIds.some(id => typeof id !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)))) throw Error('Invalid backfill account scope.');
  const scope = await source.query(`SELECT DISTINCT p.account_id FROM provider_profiles p JOIN orders o ON o.provider_id=p.id WHERE p.account_id IS NOT NULL AND o.user_email IS NOT NULL ${accountIds ? 'AND p.account_id=ANY($1::uuid[])' : ''} ORDER BY p.account_id`, accountIds ? [accountIds] : []);
  const result = { accounts: scope.length, linkedOrders: 0, createdClients: 0, adoptedClients: 0, backups: [] };
  for (const { account_id: accountId } of scope) await source.transaction(async manager => {
    const account = await manager.findOne(ProviderAccountEntity, { where: { id: accountId }, lock: { mode: 'pessimistic_write' } });
    if (!account) return;
    const profiles = await manager.find(ProviderProfileEntity, { where: { accountId } });
    const orders = await manager.find(OrderEntity, { where: { providerId: In(profiles.map(row => row.id)) }, order: { startsAt: 'ASC', id: 'ASC' } });
    const clients = await manager.find(ProviderClientEntity, { where: { accountId } });
    const pending = orders.filter(order => order.userEmail && !clients.some(client => client.id === order.selectedOptions?.providerClientId && client.platformEmail === order.userEmail.trim().toLowerCase()));
    if (!pending.length) return;
    fs.mkdirSync('tmp/backups', { recursive: true });
    const backup = `tmp/backups/provider-booking-clients-${Date.now()}-${randomUUID()}.json`;
    fs.writeFileSync(backup, JSON.stringify({ accountId, clients, orders: pending }, null, 2)); result.backups.push(backup);
    for (const order of pending) {
      const client = await ensureBookingClient(manager, accountId, order); if (!client) continue;
      const options = { ...(order.selectedOptions ?? { addOns: [], frequencyId: '', pricingId: '' }), providerClientId: client.id };
      await manager.update(OrderEntity, { id: order.id }, { selectedOptions: options }); result.linkedOrders++;
    }
    const after = await manager.find(ProviderClientEntity, { where: { accountId } });
    result.createdClients += after.filter(row => !clients.some(old => old.id === row.id)).length;
    result.adoptedClients += after.filter(row => row.platformEmail && clients.some(old => old.id === row.id && !old.platformEmail)).length;
  });
  return result;
}
async function main() {
  const source = await clientSource().initialize();
  try {
    await source.query(fs.readFileSync(path.resolve(__dirname, '../apps/api/src/database/migrations/20261125-provider-booking-clients.sql'), 'utf8'));
    const report = process.env.CLINGO_CLIENT_SCHEMA_ONLY === '1' ? { schemaReady: true } : await backfillBookingClients(source);
    console.log(JSON.stringify(report));
  } finally { await source.destroy(); }
}
module.exports = { clientSource, backfillBookingClients };
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
