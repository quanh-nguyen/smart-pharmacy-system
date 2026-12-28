const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const express = require('express');
const { pool } = require('../catalog/src/config/db');
const auth = require.resolve('../src/identity');
require.cache[auth] = {exports: {
  authenticate(req,res,next) { req.user = {id:'owner1',role:'pharmacy'}; next(); },
  authorize: (...roles) => (req,res,next) => roles.includes(req.user.role) ? next() : res.sendStatus(403)
}};
const app = express().use(express.json()).use(require('../src/care'));
app.use((err,req,res,next)=>res.status(err.statusCode || err.status || 500).json({error:err.message}));
test('Manual orders use the authenticated seller with or without a verified store', async t => {
  let store, saved;
  t.mock.method(pool,'execute',async(sql,args)=>{
    if(sql.includes('FROM pharmacies'))return [store?[store]:[]];
    if(sql.includes('FROM users'))return [[{id:'buyer1'}]];
    if(sql.startsWith('INSERT INTO manual_orders')){saved=args;return [{}];}
    throw Error(sql);
  });
  const post = () => request(app).post('/orders').send({seller_id:'someoneElse',
    customerEmail:'buyer@example.org', fulfillment:'pickup', pickupAddress:'Hà Nội',
    invoiceDetails:{},items:[{product:'Test',quantity:2,unitPrice:12000,vatRate:0}]});
  const {body} = await post().expect(201);
  assert.equal(body.order.id, saved[0]);
  assert.equal(body.order.state, "awaiting_customer");
  assert.equal(body.order.total, 24000);
  assert.deepEqual(saved.slice(1,4),['buyer1',null,'owner1']);
  assert.equal(JSON.parse(saved[4]).address,'Hà Nội');
  store={id:5,name:'Test',address:'Huế',verification_status:'pending',is_active:1};
  await post().expect(201);
  assert.equal(saved[2],5);
  assert.equal(JSON.parse(saved[4]).address,'Huế');
  assert.match(JSON.parse(saved[4]).pharmacy.name,/chưa xác minh/);
  store.verification_status='approved';
  await post().expect(201);
  assert.equal(JSON.parse(saved[4]).pharmacy.name,'Test');
  store.verification_status='rejected';
  await post().expect(403);
  store.is_active=0;
  store.verification_status='pending';
  await post().expect(403);
});
