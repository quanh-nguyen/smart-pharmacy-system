Object.assign(process.env,{MYSQL_USER:"test",MYSQL_DATABASE:"test",JWT_SECRET:require("node:crypto").randomBytes(48).toString("hex")});
process.env.NODE_ENV = 'test';
process.env.BCRYPT_SALT_ROUNDS = '10';
process.env.REFRESH_TOKENS_ENABLED = 'false';
require('../src/bootstrap');
const test = require('node:test');
const assert = require('node:assert/strict');
const auth = require('../auth/src/services/authService');
const User = require('../auth/src/models/User');
const ensure = require('../auth/src/db/emailRole');
test('upgrade legacy email key once and refuse unexpected indexes', async () => {
  let fields = ['email'], count = 0;
  const db = {
    execute: async () => [fields.map(COLUMN_NAME => ({COLUMN_NAME, NON_UNIQUE:0}))],
    async queryRaw(sql) {
      assert.match(sql,/ADD UNIQUE INDEX uniq_users_email \(email, role\)/);
      fields.push('role');
      count++;
    }
  };
  await ensure(db);
  await ensure(db);
  fields = ['role'];
  await assert.rejects(ensure(db));
  assert.equal(count,1);
});
for (const first of ['PHARMACY','CUSTOMER']) test('shared address starting with '+first, async t => {
  const rows = [];
  const email = 'example@example.org';
  const second = first === 'PHARMACY' ? 'CUSTOMER' : 'PHARMACY';
  t.mock.method(User,'exists',async q=>rows.some(r=>r.email===q.email && q.role.$in.includes(r.role)));
  t.mock.method(User,'create',async doc=>{
    const row={...doc,_id:String(rows.length+1).padStart(24,'0'),isActive:true,tokenVersion:0};
    rows.push(row);
    return row;
  });
  t.mock.method(User,'find',q=>({select(){return this;},limit:()=>rows.filter(r=>q.email===r.email && (!q.role || r.role===q.role))}));
  for (const role of [first,second]) {
    const password = 'Test!53'+role;
    await auth.register({email:email.toUpperCase(),role,password});
    await assert.rejects(auth.register({email,role,password}),{statusCode:409});
    assert.equal((await auth.login({email,role,password})).user.role,role);
  }
  await assert.rejects(auth.login({email,role:first,password:'Test!53'+second}),{statusCode:401});
  await assert.rejects(auth.login({email,password:'Test!53'+first}),{statusCode:401});
});
