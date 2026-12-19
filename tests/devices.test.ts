import test from 'node:test'
import assert from 'node:assert/strict'
import {createSdk} from '../desktop/sdk'
import {createGrgController} from '../src/hooks/useGrg'
import {devices,operations,idOperations,type GrgApi} from '../desktop/devices'

test('direct entry rejects unknown operations and never falls back',async()=>{
  const sdk=createSdk()
  for(const action of ['read','scan','printTest','xfsStatus','capabilities','execute','unknown']){
    await assert.rejects(sdk.call(0,action),/不支持/)
  }
  await assert.rejects(sdk.call(-1,'open'),/未知设备/)
  for(const op of ['iInit','iReadTrack'])await assert.rejects(sdk.call(1,op),/不支持/)
  const closed=await sdk.call(2,'close')
  assert.deepEqual('calls' in closed&&closed.calls,[])
  sdk.dispose()
})

function fixture(){
  let running=false
  const calls:string[]=[]
  const deviceApis=Object.fromEntries(devices.map(({key})=>[key,Object.fromEntries((key==='idCard'?idOperations:operations).map(op=>[op,async()=>{
    if(running)throw Error('concurrent request')
    running=true
    calls.push(key+'.'+op)
    await new Promise(resolve=>setTimeout(resolve,1))
    running=false
    if(key==='idCard'&&op==='version')throw Error('test error')
    return {responded:true,action:op,device:key,mode:'direct',elapsedMs:1,data:op==='inspect'?{version:'1.0'}:{opened:['open','iInit','iReadTrack'].includes(op),calls:[]}}
  }]))]))
  const api={...deviceApis,release:async()=>{calls.push('release')}} as GrgApi
  return {api,calls}
}

test('hook serializes five devices, exposes typed responses and recovers from errors',async()=>{
  const {api,calls}=fixture()
  const grg=createGrgController(api)
  const reports=await grg.inspectAll()
  assert.equal(reports.length,5)
  assert.equal(reports[0].responded&&reports[0].data.version,'1.0')
  const batch=grg.checkAll()
  assert.equal(grg.busy.value,true)
  const values=await batch
  assert.equal(values.length,10)
  assert.equal(values.filter(r=>!r.responded).length,1)
  assert.equal(grg.busy.value,false)
  assert.equal(calls.length,15)
  assert.equal(grg.results['idCard.version'].responded,false)
  await grg.scanner.open()
  assert.equal(grg.scanner.isOpen.value,true)
  await grg.scanner.close()
  assert.equal(grg.scanner.isOpen.value,false)
  await Promise.all([grg.printer.open(),grg.release()])
  assert.equal(grg.printer.isOpen.value,false)
  assert.equal(calls.at(-1),'release')
  grg.clear()
  assert.equal(grg.logs.value.length,0)
  assert.deepEqual(Object.keys(grg.results),[])
})

test('shared hook disposes only after the last Vue scope closes',async()=>{
  const {effectScope}=await import('vue')
  const {api,calls}=fixture()
  Object.defineProperty(globalThis,'window',{value:{grg:api},configurable:true})
  const {useGrg}=await import('../src/hooks/useGrg')
  const first=effectScope(),second=effectScope()
  try{
    const hook=first.run(useGrg)!
    assert.equal(hook,second.run(useGrg))
    await hook.scanner.open()
    first.stop()
    assert.equal(calls.length,1)
    second.stop()
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(calls.at(-1),'release')
    assert.equal(hook.scanner.isOpen.value,false)
  }finally{first.stop();second.stop();Reflect.deleteProperty(globalThis,'window')}
})

test('ID reader hook keeps the session until close',async()=>{
  const {api,calls}=fixture()
  const {idCard}=createGrgController(api)
  await idCard.iInit()
  assert.equal(idCard.isOpen.value,true)
  await idCard.iReadTrack()
  await idCard.close()
  assert.equal(idCard.isOpen.value,false)
  assert.deepEqual(calls,['idCard.iInit','idCard.iReadTrack','idCard.close'])
})

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {locations,bridgeEnv} from '../desktop/paths'

test('directory overrides persist, reject invalid paths and fall back independently',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'grg-paths-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const config=path.join(root,'paths.json')
  const roots={driver:[root],dunite:[root]}
  const driver=path.join(root,'GRGDevDriver')
  const dunite=path.join(root,'bin')
  const manual=path.join(root,'自定义 路径')
  for(const dir of [driver,dunite,manual])fs.mkdirSync(dir)
  for(const dir of [driver,manual])fs.writeFileSync(path.join(dir,'RFIDCDev.dll'),'')
  for(const dir of [dunite,manual])fs.writeFileSync(path.join(dir,'DevBaseDll.dll'),'')
  const store=locations(config,roots)
  assert.equal(store.get().driver.dir,driver)
  assert.equal(store.get().dunite.dir,dunite)
  assert.throws(()=>store.save('driver',dunite))
  assert.throws(()=>store.save('dunite',driver))
  store.save('driver',manual)
  store.save('dunite',manual)
  const reload=locations(config,roots)
  assert.equal(bridgeEnv(reload.get()).GRG_DRIVER_DIR,manual)
  assert.equal(bridgeEnv(reload.get()).GRG_DUNITE_DIR,manual)
  assert.equal(reload.save('driver').driver.dir,driver)
  assert.equal(reload.get().dunite.dir,manual)
  fs.unlinkSync(path.join(manual,'DevBaseDll.dll'))
  assert.equal(locations(config,roots).get().dunite.dir,dunite)
})

test('raw ID segments stay out of shared history and logs',async()=>{
  const {api}=fixture()
  api.idCard.iReadTrack=async()=>({
    responded:true,mode:'direct',device:'idCard',action:'iReadTrack',elapsedMs:1,
    data:{opened:false,calls:[{key:'iReadTrack',rc:0,rawHex:['abcdef','00','00']}]}
  })
  const grg=createGrgController(api)
  const reply=await grg.idCard.iReadTrack()
  assert.ok(reply.responded)
  assert.equal(reply.data.calls[0].rawHex?.[0],'abcdef')
  assert.doesNotMatch(JSON.stringify([grg.results,grg.logs.value]),/rawHex|abcdef/)
})
