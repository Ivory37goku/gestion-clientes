const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { execFileSync } = require('node:child_process');
const {openApp} = require('./fixture.cjs');
const key = 'gestion_clientes_data_v1';
const items = Array.from({length:34}, (_, i) => ({category:'Material',description:'Partida número ' + (i+1) + ' · OBRAMAT · Proveedor: Distribuidor Ejemplo · https://proveedor.invalid/ref',quantity:1,unit:'ud',unitPrice:10,unitCost:2}));
test('quotes and invoices preview and export actual multipage PDFs on mobile', async t => {
  const {page,url} = await openApp(t,{viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await page.addInitScript(({key,items}) => {
    localStorage.setItem(key,JSON.stringify({
      version:1,leads:[],works:[],tasks:[],payments:[],expenses:[],events:[],documents:[],team:[],company:{name:'Instalación Solar',taxId:'B12345678'},
      clients:[{id:'cliente',name:'Ana Pérez',taxId:'12345678A'}],
      quotes:[{id:'q',number:'P-99',clientId:'cliente',title:'Montaje de paneles',items,amount:340,taxRate:7,clientTerms:'Garantía de montaje',notes:'COSTE SECRETO',status:'Borrador'}],
      invoices:[{id:'i',number:'F-99',clientId:'cliente',sourceQuoteId:'q',title:'Factura de paneles',items,amount:340,taxRate:7,notes:'COSTE SECRETO',status:'Emitida'}, {id:'old',number:'F-01',clientId:'cliente',title:'Antigua',amount:100,taxRate:7,status:'Emitida',notes:'Detalle de factura'}]
    }));
  },{key,items});
  await page.goto(url);
  const nav = async view => {
    await page.locator('#menu-toggle').first().click();
    await page.locator('button.nav-item[data-view="' + view + '"]').click();
  };
  for (const [view,type,id,number] of [['quotes','quote','q','P-99'],['finance','invoice','i','F-99'],['finance','invoice','old','F-01']]) {
    if (id !== 'old') await nav(view);
    await page.locator('[data-action="detail"][data-type="'+type+'"][data-id="'+id+'"]').first().click();
    await page.getByRole('button',{name:'Vista de cliente / compartir PDF'}).click();
    const preview=page.locator('.customer-document');
    assert.match(await preview.textContent(),new RegExp(number));
    assert.match(await preview.textContent(),/Ana Pérez/);
    assert.doesNotMatch(await preview.textContent(),/COSTE SECRETO|OBRAMAT|Distribuidor Ejemplo|proveedor.invalid/);
    const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Descargar PDF'}).click()]);
    const path=await download.path();
    assert.equal((await fs.readFile(path)).subarray(0,5).toString(),'%PDF-');
    const pdf=execFileSync('pdftotext',['-enc','UTF-8',path,'-'],{encoding:'utf8'});
    assert.match(pdf,new RegExp(number));
    assert.match(pdf,/Ana Pérez/);
    assert.doesNotMatch(pdf,/COSTE SECRETO|OBRAMAT|Distribuidor Ejemplo|proveedor.invalid/);
    if(id==='old') assert.match(pdf,/107,00/);
    else {
      assert.match(pdf,/363,80/);
      assert.match(pdf,/Partida número 34/);
      assert.ok(pdf.split('\f').filter(s=>s.trim()).length>1);
    }
    await page.evaluate(() => {
      window.AndroidBridge = { sharePdf(data,name) { window.testSharedPdf = {data,name}; return true; } };
    });
    await page.getByRole('button',{name:'Compartir PDF',exact:true}).click();
    await page.getByText('PDF listo para compartir.').waitFor();
    const shared = await page.evaluate(() => window.testSharedPdf);
    assert.deepEqual(Buffer.from(shared.data,'base64'), await fs.readFile(path));
    await page.evaluate(() => { delete window.AndroidBridge; });
    await page.getByRole('button',{name:'Cerrar'}).click();
  }
});
