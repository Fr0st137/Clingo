const {test}=require('node:test'),assert=require('node:assert/strict'),{readFileSync}=require('node:fs'),ts=require('typescript');
const mod={exports:{}};new Function('module','exports',ts.transpileModule(readFileSync(require('node:path').resolve(__dirname,'../apps/provider/lib/provider-single-order.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod,mod.exports);
const {orderQuote,additionalPositionLines,nonNegativeMinor,singleOrderBaseMinor}=mod.exports;
test('manual single order uses the area configuration instead of the stale flat catalogue price',()=>{
 const offer={priceMinor:15000,configuration:{ratePerSquareMeterMinor:300,areaTiers:[{minSquareMeters:10,maxSquareMeters:100}]}};
 assert.equal(singleOrderBaseMinor(offer,80),24000);
 assert.equal(orderQuote(singleOrderBaseMinor(offer,80),[{label:'Okna',amount:3000}],[],{mode:'percent',value:'0'}).total,27000);
 assert.equal(singleOrderBaseMinor(offer,90),27000);
 for(const area of [0,1,10001,80.5,NaN])assert.equal(singleOrderBaseMinor(offer,area),null);
 assert.equal(singleOrderBaseMinor({priceMinor:15000},80),15000);
});
test('quote includes catalogue extras and custom positions exactly once before applying a rounded discount',()=>{const quote=orderQuote(16500,[{label:'Okna × 2',amount:6000}],[{id:'1',title:'Taras',quantity:'3',price:'12,50'}],{mode:'percent',value:'10'});assert.equal(quote.subtotal,26250);assert.equal(quote.discountMinor,2625);assert.equal(quote.total,23625);assert.equal(quote.positions[0].amount,3750);});
test('amount discounts and fractional percentages keep amounts in whole grosze',()=>{assert.equal(orderQuote(999,[],[],{mode:'percent',value:'12,5'}).total,874);assert.equal(orderQuote(16500,[],[],{mode:'amount',value:'5,25'}).total,15975);assert.equal(nonNegativeMinor('0'),0);assert.equal(nonNegativeMinor('0.01'),1);assert.equal(nonNegativeMinor('1.001'),null);});
test('blank rows are skipped but partially filled or oversized custom items are rejected',()=>{assert.deepEqual(additionalPositionLines([{id:'1',title:'',quantity:'',price:''}]),[]);for(const row of [{title:'X',quantity:'',price:''},{title:'X',quantity:'0',price:'1'},{title:'X',quantity:'1.5',price:'1'},{title:'X',quantity:'1001',price:'1'},{title:'X',quantity:'1',price:'-1'},{title:'X',quantity:'2',price:'100000'},{title:'X\u0000',quantity:'1',price:'1'}])assert.throws(()=>additionalPositionLines([{id:'1',...row}]));});
test('discounts cannot create negative, zero or oversized saved totals',()=>{for(const discount of [{mode:'percent',value:'100'},{mode:'percent',value:'101'},{mode:'percent',value:'-1'},{mode:'amount',value:'165'},{mode:'amount',value:'200'},{mode:'amount',value:'-1'},{mode:'amount',value:''}])assert.throws(()=>orderQuote(16500,[],[],discount));assert.throws(()=>orderQuote(10000000,[{label:'extra',amount:1}],[],{mode:'percent',value:'0'}));});

test('panel and API round percentage discounts at half a grosz consistently', () => {
  const { manualProjectPricing } = require('../apps/api/dist/provider/manual-project-pricing');
  const config = { durationPer100SquareMetersMinutes: 60, areaTiers: [{ minSquareMeters: 1, maxSquareMeters: null, workers: 1 }], addOns: [] };
  for (const subtotal of [249, 250, 251, 999, 10000000]) {
    for (const hundredths of [1, 1250, 6459, 6460, 6461, 8050]) {
      const discount = { mode: 'percent', value: (hundredths / 100).toFixed(2).replace('.', ',') };
      const expected = Math.floor((subtotal * hundredths + 5000) / 10000);
      const panel = orderQuote(subtotal, [], [], discount);
      const server = manualProjectPricing(config, { areaSquareMeters: 1, basePriceMinor: subtotal, quantities: {}, positions: [], discount });
      assert.equal(panel.discountMinor, expected);
      assert.equal(server.total, subtotal - expected);
    }
  }
});

test('manual pricing includes both ends of tiers but rejects gaps and out-of-range totals', () => {
  const offer = { priceMinor: 100, configuration: { ratePerSquareMeterMinor: 1000, areaTiers: [
    { minSquareMeters: 2, maxSquareMeters: 10 }, { minSquareMeters: 12, maxSquareMeters: null }
  ] } };
  for (const area of [2, 10, 12, 10000]) assert.equal(singleOrderBaseMinor(offer, area), area * 1000);
  for (const area of [1, 11, 10001, Infinity, 2.01]) assert.equal(singleOrderBaseMinor(offer, area), null);
  offer.configuration.ratePerSquareMeterMinor++;
  assert.equal(singleOrderBaseMinor(offer, 10000), null);
});
