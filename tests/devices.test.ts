import test from 'node:test'
import assert from 'node:assert/strict'
import {createService} from '../desktop/service'
import {match} from '../desktop/registry'
test('provider mapping',()=>{
  assert.deepEqual(match('HKEY_USERS\\XFS\\LOGICAL_SERVICES\\bcr\n Provider REG_SZ GrgSp_PhyBcrScanner\n').flatMap(d=>d.found),['BCR'])
})
test('mock operations and recovery',async()=>{
  const api=createService('mock')
  await api.fault(0,true)
  const pending=api.execute(0)
  await assert.rejects(api.execute(0),/忙/)
  await assert.rejects(pending,/离线/)
  await api.fault(0,false)
  for(let i=0;i<5;i++) assert.ok(await api.execute(i))
  await assert.rejects(api.execute(-1))
})
test('no simulated data in XFS mode',async()=>{
  const api=createService('xfs')
  await assert.rejects(api.execute(0))
  await assert.rejects(api.fault(0,true))
  assert.throws(()=>createService('other'))
})
test('direct mode never simulates hardware',async()=>{
  const api=createService('direct')
  await assert.rejects(api.execute(1))
  await assert.rejects(api.fault(2,true))
  await assert.rejects(api.status(0,'IDCARDREADER'))
})
test('method probes reject invalid devices and non-direct modes',async()=>{
  for(const mode of ['mock','xfs']) await assert.rejects(createService(mode).methods(0))
  for(const id of [-1,5,0.5]) await assert.rejects(createService('direct').methods(id))
})
test('reject unknown XFS actions, unsupported reads and mismatched aliases',async()=>{
  const api=createService('xfs')
  await assert.rejects(api.status(0,'IDCARDREADER','other'),/无效/)
  await assert.rejects(api.status(4,'SIU','read'),/无效/)
  await assert.rejects(api.status(0,'BCR','read'),/无效/)
})

import {createSdk} from '../desktop/sdk'
test('named device calls enforce device-specific actions',async()=>{
  const sdk=createSdk(async()=>'test dialog')
  for(const [id,action] of [[-1,'status'],[0,'scan'],[4,'read'],[1,'printTest'],[2,'unknown']] as const){
    await assert.rejects(sdk.call(id,action))
  }
  assert.equal(await sdk.call(3,'printTest'),'test dialog')
  assert.equal((await sdk.call(2,'close')).opened,false)
  await assert.rejects(sdk.call(2,'scan','IDCARDREADER'))
  sdk.dispose()
})
