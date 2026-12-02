const test=require('node:test');
const assert=require('node:assert/strict');
const {openApp}=require('./fixture.cjs');
const key='gestion_clientes_data_v1';
test('linked edits propagate in all directions without changing an independent site or another client',async t=>{
  const {page,url}=await openApp(t);
  await page.addInitScript(key=>{
    if(localStorage.getItem(key)) return;
    const site={address:'Calle del cliente',island:'Tenerife',latitude:28.2,longitude:-16.5};
    localStorage.setItem(key,JSON.stringify({version:1,company:{},tasks:[],quotes:[],invoices:[],
      leads:[{id:'l',clientId:'c',workId:'w',name:'Ana',company:'Solar',phone:'611223344',email:'old@example.test',stage:'Ganado',address:'Calle antigua'}],
      clients:[{id:'c',sourceLeadId:'l',name:'Ana',company:'Solar',phone:'611223344',email:'old@example.test',...site},{id:'other',company:'Otro cliente',address:'Calle ajena'}],
      works:[{id:'w',name:'Obra de prueba',clientId:'c',status:'Pendiente',address:'Calle antigua de obra',island:'Tenerife',latitude:28.3,longitude:-16.6},{id:'w2',name:'Obra vinculada',clientId:'c',status:'Pendiente',...site},{id:'w3',name:'Obra independiente',clientId:'c',status:'Pendiente',separateAddress:true,address:'Otro lugar'},{id:'w4',name:'Obra ajena',clientId:'other',sourceLeadId:'l',status:'Pendiente',address:'Calle ajena'}]
    }));
  },key);
  await page.goto(url);
  const form=page.locator('#entity-form');
  const dialog=page.getByRole('dialog');
  const snap=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  const openAction=async(type,id,action)=>{
    // Use the ordinary delegated action entry point, including for Ganado leads hidden by default.
    await page.evaluate(({type,id,action})=>{
      const button=document.createElement('button');
      Object.assign(button.dataset,{action,type,id});
      document.body.append(button);
      button.click();
      button.remove();
    },{type,id,action});
  };
  await openAction('work','w','detail');
  await dialog.getByRole('button',{name:'Cambiar dirección',exact:true}).click();
  await form.locator('[name=address]').fill('Calle nueva 12');
  await form.getByRole('button',{name:'Guardar',exact:true}).click();
  await dialog.getByRole('button',{name:'Editar datos del cliente',exact:true}).click();
  await form.locator('[name=email]').fill('nuevo@example.test');
  await form.locator('[name=taxId]').fill('B12345678');
  await form.getByRole('button',{name:'Guardar',exact:true}).click();
  await page.getByRole('dialog',{name:'Obra de prueba'}).waitFor();
  let state=await snap();
  const linked=[state.leads[0],state.clients[0],state.works[0],state.works[1]];
  for(const record of linked) {
    assert.equal(record.address,'Calle nueva 12');
    assert.equal(record.latitude ?? '','');
    assert.equal(record.longitude ?? '','');
  }
  assert.equal(state.leads[0].email,'nuevo@example.test');
  assert.equal(state.leads[0].taxId,'B12345678');
  await openAction('lead','l','edit');
  await form.locator('[name=address]').fill('Dirección corregida desde lead');
  await form.locator('[name=contactLanguage]').selectOption('de');
  await form.getByRole('button',{name:'Guardar',exact:true}).click();
  await page.getByRole('dialog',{name:'Ana'}).waitFor();
  state=await snap();
  assert.equal(state.clients[0].address,'Dirección corregida desde lead');
  assert.equal(state.clients[0].contactLanguage,'de');
  assert.equal(state.works[0].address,'Dirección corregida desde lead');
  assert.equal(state.works[1].address,'Dirección corregida desde lead');
  assert.equal(state.works[2].address,'Otro lugar');
  assert.equal(state.works[3].address,'Calle ajena');
  await openAction('work','w3','edit');
  await form.locator('[name=address]').fill('Emplazamiento propio');
  await form.getByRole('button',{name:'Guardar',exact:true}).click();
  await page.getByRole('dialog',{name:'Obra independiente'}).waitFor();
  state=await snap();
  assert.equal(state.works[2].address,'Emplazamiento propio');
  assert.equal(state.clients[0].address,'Dirección corregida desde lead');
});
